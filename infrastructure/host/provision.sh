#!/bin/sh
set -eu

cd "$(dirname "$0")"
if [ "$(id -u)" != 0 ]; then
  echo 'Run as root on the target Linux host.' >&2
  exit 1
fi
for file in /etc/envoyos/host.age /etc/envoyos/postgres.sops.json; do
  if [ ! -s "$file" ]; then
    echo "Missing $file. Follow docs/operations/host.md first." >&2
    exit 1
  fi
done

umask 077
export SOPS_AGE_KEY_FILE=/etc/envoyos/host.age
/usr/local/bin/sops decrypt --input-type json --output-type binary /etc/envoyos/postgres.sops.json >/dev/null
/usr/bin/docker compose -f ../compose.yaml config --quiet
/usr/bin/docker compose -f ../compose.yaml pull --policy missing

install -m 600 ../compose.yaml /etc/envoyos/compose.yaml
install -m 644 envoyos.service /etc/systemd/system/envoyos.service
systemctl daemon-reload
systemctl enable --now envoyos.service
/usr/bin/docker compose -f /etc/envoyos/compose.yaml up -d --wait --pull never
