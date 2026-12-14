#!/bin/sh
set -eu
umask 077

primary() {
  docker compose -p "${COMPOSE_PROJECT:?select the EnvoyOS project}" \
    -f "${BACKUP_COMPOSE:-infrastructure/compose.backup.yaml}" "$@"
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
