#!/bin/sh
set -eu
export DOMAIN="${OS_DOMAIN:-${DOMAIN:?}}"
export HOME_HOST="${OS_HOME_SUBDOMAIN:+home.}$DOMAIN"
mkdir -p /tmp/routes
node /etc/caddy/edge.mjs
exec caddy run --config /tmp/edge.caddy --adapter caddyfile
