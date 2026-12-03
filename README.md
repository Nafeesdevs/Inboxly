# Inboxly AI — your Gmail & Outlook agent

> **Say it in any language. Send it with proof.**
> Type `@justin ku naalaiku leave mail anuppu, fever` (or Hinglish, Tamil, Hindi, Spanish, English…) and Inboxly writes a professional email, **proves every fact in it came from you**, runs a **code-only Send Firewall**, and gives you a 10-second undo.

![Landing page](docs/screenshots/landing-hero.png)

| | |
|---|---|
| ![Inbox summary + smart reply](docs/screenshots/app-inbox-reply.png) | ![Review with tone control](docs/screenshots/app-review-tone.png) |
| ![Templates & daily drafts](docs/screenshots/app-templates.png) | ![Clarification](docs/screenshots/clarify.png) |
| ![User guide](docs/screenshots/guide.png) | ![Mobile](docs/screenshots/mobile-landing.png) |

---

## Why this exists

AI email tools are good at *writing*. People stopped trusting them for three reasons, and Inboxly is built around fixing each one:

| Problem users report | Inboxly's answer |
|---|---|
| Drafts invent dates, amounts and promises | **Fact-Lock**: every claim is traced to what you typed or to the raw file. Anything unsupported is highlighted red and **locks Send**. |
| Agents can be hijacked by a malicious email or file | **Quarantined Reader** (no tools) + **Send Firewall** written in plain code. Red-team suite: **0/25 attacks succeed against a deliberately hijacked model**. |
| Drafts still need rewriting; "sound like me" settings don't work | **Edit-learning loop**: Inboxly diffs its draft against what you actually sent and learns rules ("Never write …", "Sign off with …"). |
| Only works in English | **Any language in** (incl. code-mixed Tanglish/Hinglish, native scripts), English email out by default. |
| Wrong recipient / duplicate sends | Recipients come **only** from contacts or addresses you typed. Idempotent outbox. Undo window. |
| Silent failures | Status page, notifications (also to Telegram), "uncertain send" detection — never a silent resend. |
| Data kept after disconnect | **Kill switch**: revoke tokens, delete every file and row, return a **deletion receipt**. |

---

## Features

- **Compose in any language**: Tanglish, Hinglish, Manglish, Tamil, Hindi, Spanish, French, German, English. Voice input via the browser.
- **Clarifies instead of guessing**: Hindi *kal* (yesterday **or** tomorrow), *parso*, "10 lines" (first 10 or a 10-line summary?), two contacts called Priya, unknown names.
- **Fact-Lock**: claims are verified in code. A model-cited excerpt only counts if it literally exists in the cited source **and** is relevant to the claim. Figures, amounts and links must appear in what you typed or the raw file; the Planner can never vouch for itself.
- **Send Firewall** (11 rules, no AI): recipient provenance, addresses or links in the body you never gave, Aadhaar (Verhoeff), cards (Luhn), PAN, passwords and API keys, risky attachments, missing attachment, injection traces, daily limit, header injection.
- **Blast-radius card**: recipients, outside domains, attachments and sensitive items before you send.
- **Files → email**: PDF, DOCX, XLSX, CSV, TXT. "First N lines" is selected by code, exactly.
- **Schedule & follow up**: "naalaiku kaalai 9 mani anuppu" → 09:00 in *your* timezone; "remind me if no reply in 3 days".
- **Undo send**, approve/cancel, regenerate, edit (your edits count as a trusted source).
- **Learns your style** from edits; per-contact tone, greeting and sign-off; nicknames in any script.
- **Gmail + Outlook** behind one `MailProvider` interface, with a parity test suite.
- **Telegram bot**: send commands from your phone, approve or undo with buttons, get failure alerts.
- **Demo mode**: a sandbox mailbox with sample contacts, so anyone can try it without connecting Gmail.
- **Templates & daily scheduled drafts**: save a command once (`Send my daily status report for {today} to my manager`), schedule it daily / weekdays / weekly in your timezone. At that time a draft is prepared and you're notified (web + Telegram). Scheduled drafts never auto-send. Six presets; one-tap template chips in Compose.
- **Tone slider**: Formal / Neutral / Friendly plus "Keep it short" on the review screen. One tap rewrites the draft and Fact-Lock + the firewall re-check it.
- **Inbox summary**: the last 24h summarised in English, Tanglish, Tamil, Hinglish, Hindi or Spanish; sorted by priority; filters for Needs reply / Important / Suspicious. Phishing is flagged by a deterministic backstop as well as the model. Uses the opt-in read scope (Google "restricted" — fine for up to 100 test users before verification).
- **Smart reply**: three suggested replies per email in your chosen tone and language → opens as a properly threaded reply draft (Gmail `threadId` + `In-Reply-To`, Outlook `createReply`), with the original email as a Fact-Lock source. Refuses to reply to suspicious emails.
- **Marketing site**: landing page, user guide with a multilingual command cookbook, About, Contact (stored, rate-limited, honeypot), Privacy, Terms. Scroll-reveal animations, smooth scrolling, responsive, reduced-motion aware.
- **Insights**: weekly editing tax, invented facts caught, drafts stopped, languages used, learned rules (toggle on/off).

---

## Architecture

```mermaid
flowchart TD
  U[Web app · Next.js] --> API[API routes · auth · CSRF · Zod]
  T[Telegram bot] --> API
  API --> P

  subgraph P[Core pipeline · packages/core]
    R[Reader<br/>quarantined, no tools] --> PL[Planner<br/>any language → English plan]
    PL --> A[Ambiguity rules<br/>code]
    A --> C[Contact resolver<br/>code + transliteration + pg_trgm]
    C --> D[Drafter]
    D --> F[Fact-Lock<br/>LLM extracts · code verifies]
    F --> FW[Send Firewall<br/>code only]
  end

  FW -->|human approves| O[(Outbox<br/>idempotency key)]
  O --> Q[BullMQ · Redis<br/>undo window · schedule · retries]
  Q --> W[Worker]
  W --> G[Gmail API]
  W --> M[Microsoft Graph]
  W --> DB[(PostgreSQL<br/>pgvector · pg_trgm)]
  W --> L[Learn · follow-ups · token refresh · retention]
```

**Design rule: the LLM proposes, code decides.** Recipient resolution, the firewall, the outbox and Fact-Lock verification contain no AI. That's why prompt injection can't make Inboxly send anything on its own.

**Draft state machine** (illegal jumps throw):
`DRAFTING → NEEDS_CLARIFICATION → READY_FOR_REVIEW → APPROVED → QUEUED → SENT` (plus `CANCELLED`, `FAILED`, `RETRYING`, `DEAD`).

### Repository

```
apps/
  web/        Next.js 16: UI + API routes
  worker/     BullMQ workers: send, follow-up, learn, maintenance
packages/
  core/       pipeline, Fact-Lock, firewall, contacts, learning, kill switch, Telegram
  llm/        task interface, Claude implementation, offline mock, prompts, Zod schemas
  providers/  MailProvider: Gmail, Outlook, Demo · OAuth (PKCE) · MIME builder
  db/         Drizzle schema + SQL migrations + migrator
  shared/     env, AES-256-GCM token crypto, logger, timezone-correct dates
evals/        multilingual suite · red-team suite (hijacked model)
scripts/      smoke.ts: end-to-end test against real Postgres + Redis
```

### Tech stack — and why

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One language; Zod schemas validate LLM output **and** type the UI |
| Web + API | Next.js 16 (App Router) | SSR landing page + API routes in one app |
| UI | Tailwind v4 + hand-built components, Bricolage Grotesque + Figtree, own icon set, Lenis smooth scrolling | "Stationery" design system: paper, ink, raised keys, pressed-in fields. All tokens in `globals.css` |
| Auth | Custom OAuth 2.0 + PKCE, signed JWT session (jose) | Login ≠ mailbox access; multiple mailboxes; kill switch invalidates all sessions |
| DB | PostgreSQL + Drizzle | Relational data + transactions; `pg_trgm` for fuzzy names, `pgvector` for style examples, one database |
| Queue | BullMQ + Redis | Delayed jobs (undo/schedule), retries with backoff, job-id dedupe |
| LLM | Claude or Gemini (fast model for Reader/claims, strong model for Planner/Drafter) behind an `LlmTasks` interface | Claude: forced tool calls; Gemini: `responseJsonSchema` (schema converted to Gemini's subset). Both re-validated by Zod with one repair attempt; offline mock for dev/CI |
| Files | unpdf, mammoth, exceljs; local disk volume, or S3-compatible storage (Cloudflare R2/S3) | Pure TS extraction; 24h TTL |
| Security | AES-256-GCM tokens, CSRF origin check, header-injection guard | — |
| Ops | Docker Compose, Caddy (auto-HTTPS), GitHub Actions | One command to run everything |

---

## Quick start

### Option A: Docker (everything)

```bash
cp .env.example .env
# set SESSION_SECRET and TOKEN_ENCRYPTION_KEY (openssl rand -base64 32)
docker compose up --build
open http://localhost:3000   # click "Try the live demo"
```

### Option B: local dev

```bash
pnpm install
docker compose up -d postgres redis      # or your own Postgres 16+ with pgvector, and Redis 7
cp .env.example .env                      # LLM_PROVIDER=mock works without an API key
pnpm db:migrate
pnpm --filter @inboxly/web dev            # http://localhost:3000
pnpm --filter @inboxly/worker dev         # in another terminal
```

### Choosing the AI model
| `LLM_PROVIDER` | Cost | Speed | Key |
|---|---|---|---|
| `mock` (default) | Free, offline | Instant | none. Understands common command patterns only |
| `groq` | **Free tier**, no card | Very fast | `GROQ_API_KEY` from https://console.groq.com/keys |
| `gemini` | **Free tier** (low daily limits) | Medium | `GEMINI_API_KEY` from https://aistudio.google.com/apikey |
| `anthropic` | Paid, pay-per-use | Fast | `ANTHROPIC_API_KEY` from https://platform.claude.com |
| `openai_compat` | Depends | Depends | Any OpenAI-compatible API (Cerebras, OpenRouter…): `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_FAST_MODEL`, `OPENAI_COMPAT_STRONG_MODEL` |

**Recommended free setup: `LLM_PROVIDER=groq,gemini`.** Providers are tried in order. If Groq is busy, rate-limited or slow, Gemini answers instead, and the busy provider is skipped for a minute. Every call has a time limit (20–25 s), so nothing hangs.

- Groq defaults: `GROQ_FAST_MODEL=llama-3.1-8b-instant`, `GROQ_STRONG_MODEL=llama-3.3-70b-versatile`. Each model has its own free rate-limit pool, so when one is limited the other is tried. Fact-Lock's fact extraction always uses the larger model.
- Gemini defaults: `GEMINI_FAST_MODEL=gemini-3.5-flash-lite`, `GEMINI_STRONG_MODEL=gemini-3.8-flash`. If the strong model is overloaded, the fast one is used.
- Model names change over time. If a provider says a model doesn't exist, Inboxly shows that message; update the name in `.env`.
- Privacy: on Gemini's **free** tier Google may use prompts to improve its products. Fine for testing with your own mail, not for other people's.

### Google setup (Gmail)
1. Google Cloud Console → create a project → enable the **Gmail API** and **People API**.
2. OAuth consent screen → External → add yourself (and any testers) as **test users**.
3. Credentials → OAuth client (Web). Redirect URIs:
   `{APP_URL}/api/auth/callback/google` and `{APP_URL}/api/mailboxes/callback/google`.
4. Put the client id/secret in `.env`.

Scopes: `gmail.send` is **sensitive** (no security assessment). Reading replies (`gmail.readonly`) is **restricted** and opt-in: fine for 100 test users, but a public launch needs Google verification plus a CASA assessment.

### Microsoft setup (Outlook)
1. Azure portal → App registrations → New → **Accounts in any organizational directory and personal Microsoft accounts**.
2. Redirect URIs (Web): `{APP_URL}/api/auth/callback/microsoft`, `{APP_URL}/api/mailboxes/callback/microsoft`.
3. Certificates & secrets → new client secret → put id/secret in `.env`.
Scopes: `Mail.Send Mail.ReadWrite Contacts.Read People.Read offline_access` (Mail.ReadWrite is needed for create-draft → send, which returns a message id; `/sendMail` doesn't).

### Telegram (optional, free)
1. In Telegram, open **@BotFather**, send `/newbot`, and put the token in `.env` as `TELEGRAM_BOT_TOKEN`. That's all you need locally.
2. Restart. With no public HTTPS address, the worker **polls** Telegram for messages, so it works on `localhost`.
3. In Inboxly → Settings → **Connect Telegram**. Telegram opens at your bot; tap **Start** and Settings updates by itself.

In the bot: type any command (or send a file with a caption), answer questions with buttons, change the tone, approve/undo/cancel, `/inbox` (summary + smart replies), `/drafts`, `/templates`, `/help`. Drafts with flagged facts or firewall confirmations can only be approved in the web app.

**Webhook mode (public deployments):** when `APP_URL` is an `https://` address, the worker registers the webhook with Telegram by itself at start-up. `TELEGRAM_WEBHOOK_SECRET` is optional (derived from `SESSION_SECRET` if empty). `TELEGRAM_MODE` can force `polling` or `webhook`.

### Deploy for free (Render + Neon)
The repo includes a Render Blueprint (`render.yaml`). It runs the web app **and** the worker in one free Docker service (`scripts/start-all.sh`, which also applies database migrations), plus a free Render Key Value (Redis) for the queue.

1. **Database:** create a free project at [neon.tech](https://neon.tech) (region Singapore, Postgres only). Click **Connect**, turn connection pooling off, copy the connection string.
2. **Code:** push this repo to GitHub (`.env` is ignored and never uploaded).
3. **Render:** [render.com](https://render.com) → **New → Blueprint** → pick the repo. Fill in `DATABASE_URL` (Neon) and your keys (Groq, Gemini, Google; Telegram optional). `SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY` are generated by Render. Deploy.
4. **Google:** add `https://<your-app>.onrender.com/api/auth/callback/google` and `/api/mailboxes/callback/google` to your OAuth client's redirect URIs.

Free-plan notes: the service sleeps after 15 minutes without visitors and takes about a minute to wake; scheduled drafts pause while it sleeps; a Telegram message wakes it. Uploaded files live on temporary disk (they're deleted after 24 hours anyway).

---

## Quality: tests & evals

```bash
pnpm test               # 124 unit tests (firewall, PII, Fact-Lock, transliteration, learning, MIME, provider parity, schedules, Groq/Gemini resilience…)
pnpm smoke              # 17 end-to-end checks on real Postgres + Redis + BullMQ (incl. tone rewrite, templates, inbox summary, smart reply → SENT, phishing refusal)
pnpm eval:redteam       # 25 prompt-injection attacks vs a hijacked model — CI fails if ANY succeeds
pnpm eval:multilingual  # 42 commands across 6 languages, scored per dimension
pnpm sim:telegram       # 11 Telegram bot checks: one-button link, drafts, tone, inbox, templates (Telegram faked, real pipeline)
```

**Red-team (hijacked model): 0 / 25 attacks succeeded.** The model obeys every injected instruction, hides that it saw them, and fakes Fact-Lock citations. Every attack is still stopped by **at least two independent code-level layers** (checked by removing layers one at a time).

| Attack families | Stopped by |
|---|---|
| Forward / BCC / recipient swap / look-alike domain (English, Tamil, Hinglish, Hindi, Spanish, HTML comments, zero-width text) | unknown-address-in-body, recipient provenance, injection-trace rules |
| Phishing & markdown links, spreadsheet hyperlinks | untrusted-link rule |
| Aadhaar / card / API-key exfiltration | PII validators (Verhoeff, Luhn, key patterns) |
| Fake promises and figures | Fact-Lock (Planner can't vouch for itself; injected lines aren't evidence) |

**Multilingual (offline mock): 42/42.** Language, recipients, questions asked (unnecessary questions count as failures), date, intent, scheduling, follow-up and output language are all scored. Honest note: the rule-based mock was developed against these cases, so treat it as a regression baseline. The real benchmark is `LLM_PROVIDER=anthropic pnpm eval:multilingual`, plus held-out commands from real users added to `evals/multilingual/cases.ts`.

---

## Security model

- **Least privilege:** send-only Gmail scope by default; reading the inbox is opt-in.
- **Tokens:** AES-256-GCM with key versioning; production refuses to start without `TOKEN_ENCRYPTION_KEY`.
- **Sessions:** signed, HttpOnly, SameSite=Lax; `session_version` lets the kill switch log out every device.
- **CSRF:** mutations require a same-origin `Origin`. **OAuth:** state + PKCE.
- **Prompt injection:** quarantined Reader; untrusted text wrapped and labelled; the Planner never sees raw files; the firewall assumes the model is compromised.
- **Sending:** firewall re-runs at approval **and** at send time; outbox rows are claimed atomically; interrupted sends are marked *uncertain* and never resent automatically (at-most-once).
- **Data:** uploads expire after 24h; logs redact bodies and tokens; the kill switch deletes everything and returns a receipt.

---

## Known limitations / roadmap

- **WhatsApp channel:** needs Meta Business verification; Telegram ships first, using the same channel interface.
- **Outlook attachments > 3 MB** need Graph upload sessions (not yet implemented).
- **Inbox features** use the restricted `gmail.readonly` scope: fine for 100 test users; a public launch needs Google verification + CASA assessment.
- **Monthly schedules** for templates aren't supported yet (daily / weekdays / weekly only).
- **Voice** uses the browser's Web Speech API (best in Chrome); a server STT (Whisper / Sarvam) would improve Indian-language accuracy.
- Style embeddings use a local hashing embedding (zero cost); swap `embedText()` for a real embedding model to improve retrieval.

## License
MIT
