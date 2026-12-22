# Build release images through docker-bake.hcl, which supplies the `bundle` context from bundle.Dockerfile.
# `pnpm dev` builds only the development stage, which needs no bundle.
FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS development
WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY infrastructure/pnpm.sh /usr/local/bin/install-pnpm
RUN sh /usr/local/bin/install-pnpm
COPY scripts/package.json scripts/
COPY apps/host/package.json apps/host/
COPY packages packages
COPY scripts/web scripts/web
COPY apps/uikit apps/uikit
COPY apps/home apps/home
COPY apps/share apps/share
COPY apps/console apps/console
COPY core core
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts

FROM development AS build
ARG RELEASE_PUBLIC_KEY
RUN node --conditions=workspace-source scripts/web/Build.ts

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS caddy

# The edge renders documents for the current domain at start and on each domain change, so it keeps a JavaScript
# runtime. Alpine keeps it small; the build stages stay on Debian with the rest of the workspace.
FROM node:26.15.0-alpine@sha256:df75aada7d777a1df91caffb68473c444bd6c9704280d878e6d66b4f638a58d3
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
ENV XDG_CONFIG_HOME=/tmp/config XDG_DATA_HOME=/tmp/data
COPY --from=bundle /edge.mjs /etc/caddy/edge.mjs
COPY --from=build /workspace/apps/uikit/dist/web /srv/sites/uikit
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
COPY --from=build /workspace/apps/home/dist/web /srv/sites/home
COPY --from=build /workspace/apps/share/dist/web /srv/sites/share
COPY --from=build /workspace/apps/console/dist/web /srv/sites/console
COPY infrastructure/portable/Caddyfile /etc/caddy/Caddyfile
COPY infrastructure/portable/handoff.html infrastructure/portable/move.js /etc/caddy/
COPY infrastructure/portable/edge.sh /etc/caddy/edge.sh
USER 1000:1000
ENTRYPOINT ["sh", "/etc/caddy/edge.sh"]
