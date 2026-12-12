#!/bin/sh
set -eu

set -- postgres runtime migrator engine vault
if [ -f storage.sops.json ]; then set -- "$@" storage; fi

if [ -f valkey.sops.json ]; then set -- "$@" valkey; fi

for secret do
  target=/run/envoyos/${secret}_password
  case "$secret" in vault|storage) target=/run/envoyos/$secret ;; esac
  /usr/local/bin/sops decrypt --input-type json --output-type binary --output "$target.new" "$secret.sops.json"
  test -s "$target.new"

  # Only root can traverse /run/envoyos. Non-root containers can read their individual bind mounts.
  chmod 0444 "$target.new"
  mv "$target.new" "$target"
done

/usr/bin/docker compose up -d --wait --pull never
/usr/bin/docker compose run --rm -T --no-deps --pull never provision
