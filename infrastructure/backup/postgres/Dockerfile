FROM pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837

RUN apt-get update \
    && apt-get install -y --no-install-recommends pgbackrest=2.60.1-1.pgdg13+1 jq \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -m 0755 /etc/pgbackrest/conf.d

ENV PGBACKREST_REPO1_CIPHER_TYPE=aes-256-cbc

COPY pgbackrest.conf /etc/pgbackrest/pgbackrest.conf
COPY --chmod=0755 workspace-archive workspace-backup workspace-restore /usr/local/bin/
