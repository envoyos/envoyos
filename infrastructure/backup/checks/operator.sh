#!/bin/sh
set -eu
umask 077

primary() {
  # Cron needs only the running database and a one-shot writer, never the web stack.
  if [ -n "${BACKUP_COMPOSE:-}" ]; then
    set -- -f "$BACKUP_COMPOSE" "$@"
  else
    set -- -f infrastructure/compose.yaml -f infrastructure/backup/recovery.yaml "$@"
  fi
  if [ -f /run/envoyos/compose.env ]; then
    set -- --env-file /run/envoyos/compose.env "$@"
  fi
  COMPOSE_IGNORE_ORPHANS=true docker compose -p "${COMPOSE_PROJECT:?select the EnvoyOS project}" "$@"
}

writer() {
  primary run --rm --no-deps -T backup backup "$@"
}

postgres() {
  primary exec -T -u postgres postgres workspace-backup "$@"
}

case "${1:-}" in
  create)
    postgres check >&2
    if ! staged=$(writer stage); then
      printf '%s\n' "$staged" >&2
      exit 1
    fi
    id=$(printf '%s\n' "$staged" | jq -er .id)
    target=$(printf '%s\n' "$staged" | jq -er .targetTime)
    trap 'writer abandon "$id" >&2' EXIT
    fence=$(postgres checkpoint "$target")
    # A signed publication may outlive an interrupted database commit. Keep the point resumable.
    trap - EXIT
    writer finish "$id" "$fence"
    ;;
  observe)
    status=$(postgres status)
    writer observe "$status"
    printf '%s\n' "$status" | jq -e '.healthy' >/dev/null
    ;;
  record)
    writer drill "$(cat)"
    ;;
  verify|rehearse)
    exec sh infrastructure/backup/checks/drill.sh "$@"
    ;;
  *) echo 'Expected create, observe, record, verify or rehearse.' >&2; exit 2 ;;
esac
