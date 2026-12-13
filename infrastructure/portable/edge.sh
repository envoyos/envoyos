#!/bin/sh
set -eu
export DOMAIN="${OS_DOMAIN:-${DOMAIN:?}}"
node /etc/caddy/edge.mjs
exec caddy run --config /tmp/edge.caddy --adapter caddyfile
