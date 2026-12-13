FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS build
WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages packages
COPY modules modules
COPY apps/home apps/home
COPY apps/console apps/console
COPY core core
RUN npm install --global --no-fund --no-audit "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
RUN pnpm --filter @envoyos/home --filter @envoyos/console --filter './modules/*/web' run build
RUN set -eu; mkdir /products; \
    for app in modules/*; do \
      if [ -f "$app/web/package.json" ]; then \
        test -s "$app/web/dist/web/index.html"; \
        cp -R "$app/web/dist/web" "/products/${app##*/}"; \
      fi; \
    done

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY LICENSE /usr/share/licenses/personal-os/LICENSE
COPY modules/tide/LICENSE /usr/share/licenses/tide/LICENSE
COPY --from=build /workspace/apps/home/dist/web /srv/sites/home
COPY --from=build /workspace/apps/console/dist/web /srv/sites/console
COPY --from=build /products /srv/products
COPY infrastructure/portable/Caddyfile /etc/caddy/Caddyfile
COPY infrastructure/portable/edge.sh /etc/caddy/edge.sh
USER 1000:1000
ENTRYPOINT ["sh", "/etc/caddy/edge.sh"]
