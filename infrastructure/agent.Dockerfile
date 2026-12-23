# Build through docker-bake.hcl, which supplies the `bundle` context from bundle.Dockerfile.
FROM docker:29-cli@sha256:cc8dfc3346c62e18fef4a763004e6a4a09edbe23c2796b5a531bc416fea27439 AS cli
FROM node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214
COPY --from=cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
COPY --from=bundle /agent.mjs /opt/agent.mjs
COPY scripts/catalog/tide.json /opt/tide.json
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
WORKDIR /host
ENV HOME=/tmp
ENTRYPOINT ["flock", "-n", "-F", ".agent.lock", "node", "/opt/agent.mjs"]
