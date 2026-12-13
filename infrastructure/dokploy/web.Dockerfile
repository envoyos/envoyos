FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS base
WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages packages
COPY modules/tide modules/tide
COPY apps/home apps/home
COPY apps/share apps/share
COPY apps/console apps/console
COPY core core
RUN npm install --global --no-fund --no-audit "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm --filter @envoyos/share --filter @envoyos/home build && pnpm --filter @envoyos/console build && pnpm --filter @envoyos/tide-web build

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY --from=base /workspace/apps/home/dist/web /srv/products/home
COPY --from=base /workspace/apps/share/dist/web /srv/products/share
COPY --from=base /workspace/apps/console/dist/web /srv/products/console
COPY --from=base /workspace/modules/tide/web/dist/web /srv/products/tide
COPY infrastructure/dokploy/Caddyfile /etc/caddy/Caddyfile
