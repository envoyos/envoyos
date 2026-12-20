FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS base
WORKDIR /workspace

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/sdk/package.json packages/sdk/
COPY packages/api/package.json packages/api/
COPY packages/protocol/package.json packages/protocol/
COPY fixtures/contract/package.json fixtures/contract/
COPY core/database/package.json core/database/
COPY core/identity/package.json core/identity/
COPY core/sharing/package.json core/sharing/
COPY core/storage/package.json core/storage/
COPY core/crypto/package.json core/crypto/
COPY core/cache/package.json core/cache/
COPY core/settings/package.json core/settings/
COPY core/applications/package.json core/applications/
COPY core/policy/package.json core/policy/
COPY core/search/package.json core/search/
COPY core/events/package.json core/events/
COPY core/integrations/package.json core/integrations/
COPY core/limits/package.json core/limits/
COPY core/ai/package.json core/ai/
COPY core/agents/package.json core/agents/
COPY core/recovery/package.json core/recovery/
COPY core/telemetry/package.json core/telemetry/
COPY core/mcp/package.json core/mcp/
COPY core/notifications/package.json core/notifications/
COPY core/telegram/package.json core/telegram/
COPY core/workflows/package.json core/workflows/
COPY packages/client/package.json packages/client/
COPY apps/server/package.json apps/server/
RUN npm install --global --no-fund --no-audit "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --filter @envoyos/server... --prod --frozen-lockfile --ignore-scripts

FROM dependencies AS build
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/sdk packages/sdk
COPY packages/api packages/api
COPY packages/protocol packages/protocol
COPY fixtures/contract fixtures/contract
COPY core/database core/database
COPY core/identity core/identity
COPY core/sharing core/sharing
COPY core/storage core/storage
COPY core/crypto core/crypto
COPY core/cache core/cache
COPY core/settings core/settings
COPY core/applications core/applications
COPY core/policy core/policy
COPY core/search core/search
COPY core/events core/events
COPY core/integrations core/integrations
COPY core/limits core/limits
COPY core/ai core/ai
COPY core/agents core/agents
COPY core/recovery core/recovery
COPY core/telemetry core/telemetry
COPY core/mcp core/mcp
COPY core/notifications core/notifications
COPY core/telegram core/telegram
COPY core/workflows core/workflows
COPY packages/client packages/client
COPY apps/server apps/server
RUN pnpm exec tsc -b apps/server

FROM base
COPY --from=dependencies /workspace/ ./
COPY --from=build /workspace/core/database/dist core/database/dist
COPY --from=build /workspace/core/identity/dist core/identity/dist
COPY --from=build /workspace/core/sharing/dist core/sharing/dist
COPY --from=build /workspace/core/storage/dist core/storage/dist
COPY --from=build /workspace/core/crypto/dist core/crypto/dist
COPY --from=build /workspace/core/cache/dist core/cache/dist
COPY --from=build /workspace/core/settings/dist core/settings/dist
COPY --from=build /workspace/core/applications/dist core/applications/dist
COPY --from=build /workspace/core/policy/dist core/policy/dist
COPY --from=build /workspace/core/search/dist core/search/dist
COPY --from=build /workspace/core/events/dist core/events/dist
COPY --from=build /workspace/core/integrations/dist core/integrations/dist
COPY --from=build /workspace/core/limits/dist core/limits/dist
COPY --from=build /workspace/core/ai/dist core/ai/dist
COPY --from=build /workspace/core/agents/dist core/agents/dist
COPY --from=build /workspace/core/recovery/dist core/recovery/dist
COPY --from=build /workspace/core/telemetry/dist core/telemetry/dist
COPY --from=build /workspace/core/mcp/dist core/mcp/dist
COPY --from=build /workspace/core/notifications/dist core/notifications/dist
COPY --from=build /workspace/core/telegram/dist core/telegram/dist
COPY --from=build /workspace/core/workflows/dist core/workflows/dist
COPY --from=build /workspace/apps/server/dist apps/server/dist
# Preserve the SDK peer link to the same Effect instance as the host.
COPY --from=build /workspace/packages/sdk/node_modules packages/sdk/node_modules
COPY --from=build /workspace/packages/sdk/dist packages/sdk/dist
COPY --from=build /workspace/packages/api/dist packages/api/dist
COPY --from=build /workspace/packages/protocol/dist packages/protocol/dist
COPY --from=build /workspace/fixtures/contract/dist fixtures/contract/dist
COPY --from=build /workspace/apps/server/drizzle apps/server/drizzle
COPY --from=build /workspace/apps/server/drizzle-fixtures apps/server/drizzle-fixtures
COPY LICENSE /workspace/LICENSE
ARG REVISION=development
ENV REVISION=${REVISION} BIND=0.0.0.0 NODE_ENV=production
ENV MIGRATIONS_DIRECTORY=/workspace/apps/server/drizzle FIXTURE_MIGRATIONS_DIRECTORY=/workspace/apps/server/drizzle-fixtures
RUN install -d -o node -g node -m 0750 /files
USER node
CMD ["node", "apps/server/dist/main.js"]
