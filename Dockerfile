# One image, two processes: `web` (Next.js) and `worker` (BullMQ).
# Same image guarantees both always run the same code version.

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# ── deps: install once, cached unless a package.json changes ──
FROM base AS deps
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/llm/package.json packages/llm/
COPY packages/providers/package.json packages/providers/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile || pnpm install

# ── build ──
FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @inboxly/web build

# ── runtime ──
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup -S inboxly && adduser -S inboxly -G inboxly \
 && mkdir -p /data/uploads && chown -R inboxly:inboxly /data
COPY --from=build --chown=inboxly:inboxly /app /app
USER inboxly
EXPOSE 3000
# Default command runs the web app; the worker and migrate services override it.
# Binaries are called directly (not through pnpm) so start-up never needs the internet.
# For a single-container host (Render), run: sh scripts/start-all.sh
WORKDIR /app/apps/web
CMD ["./node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
