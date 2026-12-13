FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS base
WORKDIR /workspace

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/api/package.json packages/api/
COPY packages/protocol/package.json packages/protocol/
COPY core/database/package.json core/database/
COPY core/identity/package.json core/identity/
COPY core/sharing/package.json core/sharing/
COPY core/storage/package.json core/storage/
COPY core/cache/package.json core/cache/
COPY core/settings/package.json core/settings/
COPY core/search/package.json core/search/
COPY core/events/package.json core/events/
COPY core/integrations/package.json core/integrations/
COPY core/ai/package.json core/ai/
COPY core/agents/package.json core/agents/
COPY core/recovery/package.json core/recovery/
COPY core/telemetry/package.json core/telemetry/
COPY core/mcp/package.json core/mcp/
COPY core/notifications/package.json core/notifications/
COPY core/telegram/package.json core/telegram/
COPY core/workflows/package.json core/workflows/
COPY packages/client/package.json packages/client/
COPY modules/tide/domain/package.json modules/tide/domain/
COPY modules/tide/x/package.json modules/tide/x/
COPY modules/tide/server/package.json modules/tide/server/
COPY apps/server/package.json apps/server/
RUN npm install --global --no-fund --no-audit "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --filter @envoyos/server... --prod --frozen-lockfile --ignore-scripts

FROM dependencies AS build
COPY packages/ui/package.json packages/ui/
COPY packages/react/package.json packages/react/
COPY apps/home/package.json apps/home/
COPY apps/share/package.json apps/share/
COPY scripts/package.json scripts/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/api packages/api
COPY packages/protocol packages/protocol
COPY core/database core/database
COPY core/identity core/identity
COPY core/sharing core/sharing
COPY core/storage core/storage
COPY core/cache core/cache
COPY core/settings core/settings
COPY core/search core/search
COPY core/events core/events
COPY core/integrations core/integrations
COPY core/ai core/ai
COPY core/agents core/agents
COPY core/recovery core/recovery
COPY core/telemetry core/telemetry
COPY core/mcp core/mcp
COPY core/notifications core/notifications
COPY core/telegram core/telegram
COPY core/workflows core/workflows
COPY packages/client packages/client
COPY modules/tide/domain modules/tide/domain
COPY modules/tide/x modules/tide/x
COPY modules/tide/server modules/tide/server
COPY modules/tide/skills modules/tide/skills
COPY apps/server apps/server
COPY packages/ui packages/ui
COPY packages/react packages/react
COPY apps/home apps/home
COPY apps/share apps/share
COPY scripts/identity/Build.ts scripts/identity/Vite.ts scripts/identity/
RUN pnpm exec tsc -b apps/server && node scripts/identity/Build.ts

FROM base
COPY --from=dependencies /workspace/ ./
COPY --from=build /workspace/core/database/dist core/database/dist
COPY --from=build /workspace/core/identity/dist core/identity/dist
COPY --from=build /workspace/core/sharing/dist core/sharing/dist
COPY --from=build /workspace/core/storage/dist core/storage/dist
COPY --from=build /workspace/core/cache/dist core/cache/dist
COPY --from=build /workspace/core/settings/dist core/settings/dist
COPY --from=build /workspace/core/search/dist core/search/dist
COPY --from=build /workspace/core/events/dist core/events/dist
COPY --from=build /workspace/core/integrations/dist core/integrations/dist
COPY --from=build /workspace/core/ai/dist core/ai/dist
COPY --from=build /workspace/core/agents/dist core/agents/dist
COPY --from=build /workspace/core/recovery/dist core/recovery/dist
COPY --from=build /workspace/core/telemetry/dist core/telemetry/dist
COPY --from=build /workspace/core/mcp/dist core/mcp/dist
COPY --from=build /workspace/core/notifications/dist core/notifications/dist
COPY --from=build /workspace/core/telegram/dist core/telegram/dist
COPY --from=build /workspace/core/workflows/dist core/workflows/dist
COPY --from=build /workspace/modules/tide/domain/dist modules/tide/domain/dist
COPY --from=build /workspace/modules/tide/x/dist modules/tide/x/dist
COPY --from=build /workspace/modules/tide/server/dist modules/tide/server/dist
COPY --from=build /workspace/modules/tide/server/assets modules/tide/server/assets
COPY --from=build /workspace/modules/tide/skills modules/tide/skills
COPY --from=build /workspace/apps/server/dist apps/server/dist
COPY --from=build /workspace/packages/api/dist packages/api/dist
COPY --from=build /workspace/packages/protocol/dist packages/protocol/dist
COPY --from=build /workspace/apps/server/drizzle apps/server/drizzle
COPY --from=build /workspace/apps/server/drizzle-fixtures apps/server/drizzle-fixtures
COPY LICENSE /workspace/LICENSE
ARG REVISION=development
ENV REVISION=${REVISION} BIND=0.0.0.0 NODE_ENV=production
USER node
CMD ["node", "apps/server/dist/main.js"]
