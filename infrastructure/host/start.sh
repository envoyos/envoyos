#!/bin/sh
set -eu

for secret in postgres runtime migrator engine; do
  target=/run/envoyos/${secret}_password
  /usr/local/bin/sops decrypt --input-type json --output-type binary --output "$target.new" "$secret.sops.json"
  test -s "$target.new"

  # Only root can traverse /run/envoyos. Non-root containers can read their individual bind mounts.
  chmod 0444 "$target.new"
  mv "$target.new" "$target"
done

/usr/bin/docker compose up -d --wait --pull never
/usr/bin/docker compose run --rm -T --no-deps --pull never provision
