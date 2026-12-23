# Build through docker-bake.hcl, which supplies the `bundle` context from bundle.Dockerfile.
FROM node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS node
FROM golang:1.27.5-bookworm@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS encryption
RUN CGO_ENABLED=0 go install filippo.io/age/cmd/age@v1.4.0
RUN CGO_ENABLED=0 go install filippo.io/age/cmd/age-keygen@v1.4.0
FROM restic/restic:0.20.0@sha256:93999df80d4ac6cb148e82d2ef1fe6a81996f17ff535e772723538211b31555a AS restic
FROM pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837
RUN apt-get update && apt-get install -y --no-install-recommends jq libatomic1 tzdata-legacy && rm -rf /var/lib/apt/lists/*
COPY --from=encryption /go/bin/age-keygen /usr/local/bin/age-keygen
COPY --from=encryption /go/bin/age /usr/local/bin/age
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --from=restic /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY infrastructure/postgres/provision.* /provision/
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=bundle /archive.mjs /maintenance/archive.mjs
COPY infrastructure/maintenance/*.sh infrastructure/maintenance/*.jq /maintenance/
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
ENTRYPOINT ["sh", "/maintenance/run.sh"]
