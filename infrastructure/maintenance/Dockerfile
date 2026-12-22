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
RUN node scripts/distribution/BundleAgent.ts --archive

FROM golang:1.27.4-bookworm@sha256:ce59b41415e2524ae99926fe1f37ce48ba8c194dcbd2a56a65436cdcefa2bd34 AS encryption
RUN CGO_ENABLED=0 go install filippo.io/age/cmd/age@v1.4.0
RUN CGO_ENABLED=0 go install filippo.io/age/cmd/age-keygen@v1.4.0
FROM restic/restic:0.20.0@sha256:c907f4b76cf63e41517573a37b0319ff78b83db524aac3401a1cf54521d8f2a4 AS restic
FROM pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837
RUN apt-get update && apt-get install -y --no-install-recommends jq libatomic1 tzdata-legacy && rm -rf /var/lib/apt/lists/*
COPY --from=encryption /go/bin/age-keygen /usr/local/bin/age-keygen
COPY --from=encryption /go/bin/age /usr/local/bin/age
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --from=restic /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY infrastructure/postgres/provision.* /provision/
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /workspace/scripts/dist/archive.mjs /maintenance/archive.mjs
COPY infrastructure/maintenance/*.sh /maintenance/
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
ENTRYPOINT ["sh", "/maintenance/run.sh"]
