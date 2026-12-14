#!/bin/sh
set -eu
umask 077

compose() {
  if [ -f /run/envoyos/compose.env ]; then
    /usr/bin/docker compose --env-file /run/envoyos/compose.env "$@"
  elif [ -e .runtime-enabled ]; then
    echo 'Missing active /run/envoyos/compose.env. Restore the selected Compose inputs first.' >&2
    return 1
  else
    /usr/bin/docker compose -f compose.yaml "$@"
  fi
}

# Stop the stack that was actually started, even after its encrypted inputs change.
if [ "${1:-}" = stop ]; then
  compose down
  exit
fi

# Keep the last working selection available to ExecStop. The marker survives a reboot.
if [ ! -f compose.env.sops.json ] && { [ -e .runtime-enabled ] || [ -f /run/envoyos/compose.env ]; }; then
  echo 'Missing compose.env.sops.json. Restore it or follow the database-only transition in host.md.' >&2
  exit 1
fi

decrypt() {
  target=/run/envoyos/$2
  /usr/local/bin/sops decrypt --input-type json --output-type binary --output "$target.new" "$1.sops.json"
  test -s "$target.new"
  # Only root can traverse /run/envoyos. Containers need read access to individual mounts.
  case "$2" in
    *.env) chmod 0600 "$target.new" ;;
    *) chmod 0444 "$target.new" ;;
  esac
  mv "$target.new" "$target"
}

for secret in postgres runtime migrator engine; do
  decrypt "$secret" "${secret}_password"
done
decrypt vault vault

for input in valkey storage providers.env telemetry.env intelligence.env integrations.env appearance.env \
  axiom_token monitor_password redis_exporter heartbeat.curl pgbackrest-writer.conf \
  backup.env backup-storage recovery-signing recovery-public compose.env; do
  file=$input
  if [ "$input" = valkey ]; then file=valkey_password; fi
  if [ -f "$input.sops.json" ]; then
    decrypt "$input" "$file"
  else
    rm -f "/run/envoyos/$file"
  fi
done

if [ -f /run/envoyos/compose.env ]; then
  : > .runtime-enabled
fi
compose up -d --wait --pull never postgres
compose run --rm -T --no-deps --pull never provision
if [ -f /run/envoyos/compose.env ]; then
  compose up -d --wait --pull never
fi
