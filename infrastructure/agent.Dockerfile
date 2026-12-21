FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS build
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
RUN npm install --global --no-fund --no-audit "$(node -p 'require("./package.json").packageManager')"
COPY scripts/package.json scripts/
COPY apps/host/package.json apps/host/
COPY packages packages
COPY core core
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY apps/host apps/host
COPY scripts/distribution scripts/distribution
RUN node scripts/distribution/BundleAgent.ts

FROM docker:29-cli@sha256:ecf051c00bf817e3c992848bfbf239024020e83198fad7a304f2f5cb329c361e AS cli
FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
COPY --from=cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
COPY --from=build /workspace/scripts/dist/agent.mjs /opt/agent.mjs
COPY scripts/catalog/tide.json /opt/tide.json
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
WORKDIR /host
ENV HOME=/tmp
ENTRYPOINT ["flock", "-n", "-F", ".agent.lock", "node", "/opt/agent.mjs"]
