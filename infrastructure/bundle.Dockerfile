# Bundles the host agent, the archive inventory and the edge renderer once for every role image.
# docker-bake.hcl passes this target to agent, maintenance and web as the `bundle` build context.
FROM node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS build
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY infrastructure/pnpm.sh /usr/local/bin/install-pnpm
RUN sh /usr/local/bin/install-pnpm
COPY scripts/package.json scripts/
COPY apps/host/package.json apps/host/
COPY packages packages
COPY core core
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY apps/host apps/host
COPY scripts/distribution scripts/distribution
COPY scripts/web scripts/web
RUN node scripts/distribution/BundleAgent.ts \
  && node scripts/distribution/BundleAgent.ts --archive \
  && node scripts/web/BundleEdge.ts

FROM scratch
COPY --from=build /workspace/scripts/dist/agent.mjs /workspace/scripts/dist/archive.mjs /workspace/scripts/dist/edge.mjs /
