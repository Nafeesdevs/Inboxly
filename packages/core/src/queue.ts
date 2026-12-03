import { Queue, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import { env } from "@inboxly/shared";

/**
 * Queues:
 *  send        — delayed jobs (undo window + scheduled sends), retries with backoff
 *  followup    — "remind me if no reply in N days"
 *  learn       — diff AI draft vs sent email, update style rules
 *  maintenance — token refresh, upload retention, stuck-send sweeper (repeatable)
 */
export const QUEUES = {
  send: "send",
  followup: "followup",
  learn: "learn",
  maintenance: "maintenance",
} as const;
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export interface SendJob {
  outboxId: string;
}
export interface FollowupJob {
  followupId: string;
}
export interface LearnJob {
  draftId: string;
}
export interface MaintenanceJob {
  task: "refresh_tokens" | "retention" | "sweep_stuck_sends" | "run_templates";
}

/**
 * A new ioredis client. BullMQ needs maxRetriesPerRequest=null for blocking commands.
 * Each Worker should get its own client; Queues share one.
 */
export function redisConnection(): Redis {
  return new Redis(env().REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true, lazyConnect: false });
}

let sharedRedis: Redis | undefined;
function queueConnection(): Redis {
  sharedRedis ??= redisConnection();
  return sharedRedis;
}

const queues = new Map<string, Queue>();
export function getQueue(name: QueueName): Queue {
  let q = queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection: queueConnection(),
      defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 5000 },
    });
    queues.set(name, q);
  }
  return q;
}

export const SEND_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 30_000 },
};

export async function enqueueSend(outboxId: string, delayMs: number): Promise<void> {
  // jobId = outboxId → BullMQ refuses duplicates, so a double-click can't enqueue twice.
  await getQueue(QUEUES.send).add("send", { outboxId } satisfies SendJob, { ...SEND_JOB_OPTIONS, jobId: outboxId, delay: Math.max(0, delayMs) });
}

export async function cancelSendJob(outboxId: string): Promise<boolean> {
  const job = await getQueue(QUEUES.send).getJob(outboxId);
  if (!job) return false;
  const state = await job.getState();
  if (state === "delayed" || state === "waiting" || state === "prioritized") {
    await job.remove();
    return true;
  }
  return false;
}

export async function enqueueFollowup(followupId: string, delayMs: number): Promise<void> {
  await getQueue(QUEUES.followup).add("followup", { followupId } satisfies FollowupJob, { jobId: `fu_${followupId}`, delay: delayMs, attempts: 3 });
}

export async function enqueueLearn(draftId: string): Promise<void> {
  await getQueue(QUEUES.learn).add("learn", { draftId } satisfies LearnJob, { jobId: `learn_${draftId}`, attempts: 2 });
}

export async function closeQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((q) => q.close()));
  queues.clear();
  await sharedRedis?.quit().catch(() => undefined);
  sharedRedis = undefined;
}
