#!/bin/sh
set -eu

# Route only products included in this release and enabled on this host.
{
  cat /etc/caddy/Caddyfile
  for product in /srv/products/*; do
    [ -f "$product/index.html" ] || continue
    id=${product##*/}
    case ",${DISABLED:-}," in
      *",$id,"*) continue ;;
    esac
    printf '\nhttp://%s.%s:8080 {\n\timport site products/%s\n}\n' "$id" "${DOMAIN:?}" "$id"
  done
} > /tmp/edge.caddy

exec caddy run --config /tmp/edge.caddy --adapter caddyfile
