#!/bin/sh
set -eu
umask 077

: "${RECOVERY_IMAGE:?use the recovery image for this release}"
: "${RECOVERY_PUBLIC_FILE:?supply an independent verification key}"
: "${RECOVERY_IDENTITY_FILE:?supply the offline age identity}"
: "${RESTORE_STORAGE_FILE:?supply independent reader and disposable replacement storage}"

project=workspace-drill-$(openssl rand -hex 12)
work=$(mktemp -d "${DRILL_DIRECTORY:?select a private temporary filesystem}/$project.XXXXXXXX")
export UNPACKED_KIT="$work/kit"
started=$(date +%s)
active=no
healthy=false

cluster() {
  docker compose --env-file /dev/null -p "$project" \
    -f infrastructure/backup/restore/compose.yaml \
    -f infrastructure/backup/restore/operator.yaml "$@"
}

reader() {
  credentials=${RESTORE_ENV_FILE:-/run/envoyos/restore.env}
  if [ ! -f "$credentials" ]; then credentials=/dev/null; fi
  docker run --rm --read-only --cap-drop ALL --user "$(id -u):$(id -g)" \
    --env-file "$credentials" \
    -v "$RECOVERY_PUBLIC_FILE:/public:ro" -e RECOVERY_PUBLIC_FILE=/public \
    -v "$RECOVERY_IDENTITY_FILE:/identity:ro" -e RECOVERY_IDENTITY_FILE=/identity \
    -v "$RESTORE_STORAGE_FILE:/storage:ro" -e STORAGE_FILE=/storage \
    -v "$work:/output" "$RECOVERY_IMAGE" "$@"
}

cleanup() {
  if [ "$active" = yes ]; then cluster down --volumes >&2; fi
  rm -rf -- "$work"
  if [ "$1" = rehearse ] && [ -n "${id:-}" ]; then
    jq -cn --arg id "$id" --argjson start "$started" --argjson end "$(date +%s)" --argjson healthy "$healthy" \
      '{id:$id, started:($start*1000), finished:($end*1000), healthy:$healthy}'
  fi
}
trap 'cleanup "$1"' EXIT

id=${2:-}
if [ -z "$id" ]; then
  reader recovery points >"$work/points"
  jq -er '.[]' "$work/points" >"$work/candidates"
  while read -r candidate; do
    reader recovery plan "$candidate" >"$work/plan"
    jq -ce --arg id "$candidate" '. + {id:$id}' "$work/plan" >>"$work/plans"
  done <"$work/candidates"
  id=$(jq -ers 'max_by(.targetTime).id' "$work/plans")
fi
test -n "$id"
plan=$(reader recovery plan "$id")
reader backup verify "$id" >&2
if [ "$1" = verify ]; then exit 0; fi
test "$1" = rehearse
test "$(printf '%s' "$plan" | jq -er .image)" = "${IMAGE:?select the matching release digest}"

BACKUP_ID=$(printf '%s' "$plan" | jq -er .backupId)
RECOVERY_TIME=$(printf '%s' "$plan" | jq -er .targetTime)
RECOVERY_TIMELINE=$(printf '%s' "$plan" | jq -er .timeline)
export BACKUP_ID RECOVERY_TIME RECOVERY_TIMELINE

reader recovery unpack "$id" /output/kit >&2
active=yes
cluster up -d --wait postgres >&2
cluster run --rm --no-deps -T --user "$(id -u):$(id -g)" operator recovery prepare "$id" >&2
cluster exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d workspace \
  -c "select phase from recovery.isolation where id='installation'" | grep -qx restored
cluster exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d engine \
  -c 'select 1' | grep -qx 1
if [ -n "${RECOVERY_APPLICATION:-}" ]; then
  "${ENVOYOS_CLI:-envoyos}" app recover "$RECOVERY_APPLICATION" --source "$(cluster ps -q postgres)" >&2
fi
healthy=true
