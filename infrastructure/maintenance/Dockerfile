FROM golang:1.27.4-bookworm@sha256:ce59b41415e2524ae99926fe1f37ce48ba8c194dcbd2a56a65436cdcefa2bd34 AS encryption
RUN CGO_ENABLED=0 go install filippo.io/age/cmd/age@v1.4.0
FROM restic/restic:0.20.0@sha256:c907f4b76cf63e41517573a37b0319ff78b83db524aac3401a1cf54521d8f2a4 AS restic
FROM pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837
COPY --from=encryption /go/bin/age /usr/local/bin/age
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --from=restic /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY infrastructure/postgres/provision.* /provision/
COPY infrastructure/maintenance/*.sh /maintenance/
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
ENTRYPOINT ["sh", "/maintenance/run.sh"]
