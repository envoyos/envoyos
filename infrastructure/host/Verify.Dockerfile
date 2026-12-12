FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
WORKDIR /workspace
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY scripts/package.json scripts/
COPY core/database/package.json core/database/
COPY apps/server/package.json apps/server/
COPY apps/e2e/package.json apps/e2e/
COPY packages/protocol/package.json packages/protocol/
COPY packages/api/package.json packages/api/
COPY packages/client/package.json packages/client/
COPY fixtures/apps/package.json fixtures/apps/
RUN npm install --global --no-fund --no-audit "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY . .
RUN pnpm check && pnpm build
ENTRYPOINT ["node", "scripts/dist/bin.js", "--version"]
