ARG ENVOYOS_IMAGE=envoyos-server:local
FROM golang:1.27.4-bookworm@sha256:ce59b41415e2524ae99926fe1f37ce48ba8c194dcbd2a56a65436cdcefa2bd34 AS encryption
RUN CGO_ENABLED=0 go install filippo.io/age/cmd/age@v1.4.0

FROM ${ENVOYOS_IMAGE}
COPY --from=encryption /go/bin/age /usr/local/bin/age
ENTRYPOINT ["node","apps/server/dist/RecoveryOperator.js"]
