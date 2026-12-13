#!/bin/sh
set -eu

cd "$(dirname "$0")"
if [ "$(id -u)" != 0 ]; then
  echo 'Run as root on the target Linux host.' >&2
  exit 1
fi

umask 077
export SOPS_AGE_KEY_FILE=/etc/personal-os/host.age
if [ ! -s "$SOPS_AGE_KEY_FILE" ]; then
  echo 'Missing host key. Follow docs/operations/host.md first.' >&2
  exit 1
fi

for secret in postgres runtime migrator engine vault; do
  file="/etc/personal-os/$secret.sops.json"
  if [ ! -s "$file" ]; then
    echo "Missing $file. Follow docs/operations/host.md first." >&2
    exit 1
  fi

  /usr/local/bin/sops decrypt --input-type json --output-type binary "$file" >/dev/null
done

/usr/bin/docker compose -f ../compose.yaml config --quiet
/usr/bin/docker compose -f ../compose.yaml pull --policy missing

install -d -m 755 /etc/personal-os/postgres
install -m 644 ../postgres/provision.sh ../postgres/provision.sql /etc/personal-os/postgres/
install -m 600 start.sh /etc/personal-os/start.sh
install -m 600 ../compose.yaml /etc/personal-os/compose.yaml
install -m 644 personal-os.service /etc/systemd/system/personal-os.service

systemctl daemon-reload
systemctl enable personal-os.service
systemctl reload-or-restart personal-os.service
