process.env.INBOXLY_SERVICE ??= "worker";

import { UnrecoverableError, Worker, type Job } from "bullmq";
import {
  checkFollowup,
  closeQueues,
  getAccessToken,
  getQueue,
  learnFromSentDraft,
  markSendDead,
  PermanentSendError,
  performSend,
  purgeExpiredUploads,
  runDueTemplates,
  registerTelegramWebhook,
  runTelegramPolling,
  telegramConfigured,
  telegramMode,
  QUEUES,
  redisConnection,
  sweepStuckSends,
  type FollowupJob,
  type LearnJob,
  type MaintenanceJob,
  type SendJob,
} from "@inboxly/core";
import { and, closeDb, db, drafts, eq, lt, mailboxAccounts } from "@inboxly/db";
import { logger } from "@inboxly/shared";



// ── send: undo-window + scheduled sends, retried with exponential backoff ──
// Each worker gets its own Redis client; we keep them to close on shutdown.
const clients: ReturnType<typeof redisConnection>[] = [];
const conn = () => {
  const c = redisConnection();
  clients.push(c);
  return c;
};

const sendWorker = new Worker<SendJob>(
  QUEUES.send,
  async (job) => {
    try {
      const outcome = await performSend(job.data.outboxId);
      logger.info({ outboxId: job.data.outboxId, outcome: outcome.kind }, "send job done");
      return outcome;
    } catch (err) {
      // Permanent errors must not be retried (auth lost, firewall block, provider rejection)
      if (err instanceof PermanentSendError) throw new UnrecoverableError(err.message);
      throw err;
    }
  },
  { connection: conn(), concurrency: 5, limiter: { max: 20, duration: 1000 } },
);

sendWorker.on("failed", async (job: Job<SendJob> | undefined, err) => {
  if (!job) return;
  const exhausted = job.attemptsMade >= (job.opts.attempts ?? 1) || err instanceof UnrecoverableError;
  logger.warn({ outboxId: job.data.outboxId, attempts: job.attemptsMade, exhausted, err: err.message }, "send job failed");
  if (exhausted && !(err instanceof UnrecoverableError)) await markSendDead(job.data.outboxId, err.message);
});

// ── follow-up reminders ──
const followupWorker = new Worker<FollowupJob>(QUEUES.followup, async (job) => checkFollowup(job.data.followupId), { connection: conn(), concurrency: 5 });

// ── edit-learning ──
const learnWorker = new Worker<LearnJob>(
  QUEUES.learn,
  async (job) => {
    const [d] = await db().select().from(drafts).where(eq(drafts.id, job.data.draftId));
    if (!d?.aiBodyText) return { skipped: true };
    const a = await learnFromSentDraft({ userId: d.userId, draftId: d.id, aiBody: d.aiBodyText, finalBody: d.bodyText });
    return { editDistancePct: a.editDistancePct };
  },
  { connection: conn(), concurrency: 3 },
);

// ── maintenance: token refresh, upload retention, stuck-send sweeper ──
const maintenanceWorker = new Worker<MaintenanceJob>(
  QUEUES.maintenance,
  async (job) => {
    switch (job.data.task) {
      case "refresh_tokens": {
        // Refresh tokens that expire in the next 15 minutes so scheduled sends never hit an expired token.
        const soon = new Date(Date.now() + 15 * 60_000);
        const due = await db()
          .select()
          .from(mailboxAccounts)
          .where(and(eq(mailboxAccounts.status, "connected"), lt(mailboxAccounts.tokenExpiresAt, soon)));
        let ok = 0;
        for (const mb of due) {
          await getAccessToken(mb)
            .then(() => ok++)
            .catch((err) => logger.warn({ mailboxId: mb.id, err: (err as Error).message }, "token refresh failed"));
        }
        return { checked: due.length, refreshed: ok };
      }
      case "retention":
        return { purged: await purgeExpiredUploads() };
      case "sweep_stuck_sends":
        return { markedUncertain: await sweepStuckSends() };
      case "run_templates":
        // Scheduled templates only ever create DRAFTS for review — they never send by themselves.
        return { drafted: await runDueTemplates() };
    }
  },
  { connection: conn(), concurrency: 1 },
);

async function scheduleMaintenance() {
  const q = getQueue(QUEUES.maintenance);
  await q.upsertJobScheduler("refresh_tokens", { every: 5 * 60_000 }, { name: "maintenance", data: { task: "refresh_tokens" } });
  await q.upsertJobScheduler("retention", { every: 30 * 60_000 }, { name: "maintenance", data: { task: "retention" } });
  await q.upsertJobScheduler("run_templates", { every: 60_000 }, { name: "maintenance", data: { task: "run_templates" } });
  await q.upsertJobScheduler("sweep_stuck_sends", { every: 2 * 60_000 }, { name: "maintenance", data: { task: "sweep_stuck_sends" } });
}

const workers = [sendWorker, followupWorker, learnWorker, maintenanceWorker];
for (const w of workers) {
  w.on("error", (err) => logger.error({ err: err.message, queue: w.name }, "worker error"));
}

// Telegram without a public URL: the worker asks Telegram for new messages (long polling).
let stopping = false;
if (telegramConfigured() && telegramMode() === "polling") {
  void runTelegramPolling(() => stopping).catch((err) => logger.error({ err: (err as Error).message }, "telegram polling stopped"));
}
// Public HTTPS app (e.g. Render): Telegram calls the web app's webhook instead.
if (telegramConfigured() && telegramMode() === "webhook") {
  void registerTelegramWebhook().catch((err) => logger.error({ err: (err as Error).message }, "telegram webhook setup failed"));
}

// Free hosts like Render put the app to sleep after 15 minutes without visitors, and the
// next visitor waits about a minute. On Render the worker visits the app's own public
// address every 10 minutes, which counts as a visitor, so the app never falls asleep.
// Set KEEP_AWAKE=false to turn this off.
const keepAwakeUrl = process.env.RENDER_EXTERNAL_URL;
let keepAwakeTimer: NodeJS.Timeout | undefined;
if (keepAwakeUrl && process.env.KEEP_AWAKE !== "false") {
  const ping = async () => {
    try {
      const res = await fetch(`${keepAwakeUrl.replace(/\/$/, "")}/api/health`, { signal: AbortSignal.timeout(30_000) });
      logger.debug({ status: res.status }, "keep-awake: visited own health check");
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "keep-awake: visit failed");
    }
  };
  keepAwakeTimer = setInterval(() => void ping(), 10 * 60_000);
  void ping();
  logger.info({ url: keepAwakeUrl }, "keep-awake: visiting own address every 10 minutes");
}

scheduleMaintenance()
  .then(() => logger.info({ queues: Object.values(QUEUES) }, "Inboxly worker started"))
  .catch((err) => {
    logger.error({ err }, "failed to schedule maintenance jobs");
    process.exit(1);
  });

async function shutdown(signal: string) {
  logger.info({ signal }, "worker shutting down");
  stopping = true;
  if (keepAwakeTimer) clearInterval(keepAwakeTimer);
  await Promise.allSettled(workers.map((w) => w.close()));
  await Promise.allSettled(clients.map((c) => c.quit()));
  await closeQueues();
  await closeDb();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
