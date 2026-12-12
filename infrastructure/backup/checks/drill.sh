#!/bin/sh
set -eu
umask 077

: "${ENVOYOS_RECOVERY_IMAGE:?use the recovery image for this release}"
: "${ENVOYOS_RECOVERY_REPOSITORY:?select a read-only copy of the signed archive}"
: "${ENVOYOS_RECOVERY_PUBLIC_FILE:?supply an independent verification key}"
: "${ENVOYOS_RECOVERY_IDENTITY_FILE:?supply the offline age identity}"
: "${ENVOYOS_RESTORE_STORAGE_FILE:?supply independent reader and disposable replacement storage}"

project=envoyos-drill-$(openssl rand -hex 12)
work=$(mktemp -d "${ENVOYOS_DRILL_DIRECTORY:?select a private temporary filesystem}/$project.XXXXXXXX")
export ENVOYOS_UNPACKED_KIT="$work/kit"
started=$(date +%s)
active=no
healthy=false

cluster() {
  docker compose --env-file /dev/null -p "$project" \
    -f infrastructure/backup/restore/compose.yaml \
    -f infrastructure/backup/restore/operator.yaml \
    -f infrastructure/backup/restore/client.yaml "$@"
}

reader() {
  docker run --rm --read-only --cap-drop ALL --user "$(id -u):$(id -g)" \
    -v "$ENVOYOS_RECOVERY_REPOSITORY:/repository:ro" -e ENVOYOS_RECOVERY_REPOSITORY=/repository \
    -v "$ENVOYOS_RECOVERY_PUBLIC_FILE:/public:ro" -e ENVOYOS_RECOVERY_PUBLIC_FILE=/public \
    -v "$ENVOYOS_RECOVERY_IDENTITY_FILE:/identity:ro" -e ENVOYOS_RECOVERY_IDENTITY_FILE=/identity \
    -v "$ENVOYOS_RESTORE_STORAGE_FILE:/storage:ro" -e ENVOYOS_STORAGE_FILE=/storage \
    -v "$work:/output" "$ENVOYOS_RECOVERY_IMAGE" "$@"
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
  id=$(jq -es 'max_by(.targetTime).id' "$work/plans")
fi
test -n "$id"
plan=$(reader recovery plan "$id")
reader backup verify "$id" >&2
if [ "$1" = verify ]; then exit 0; fi
test "$1" = rehearse
test "$(printf '%s' "$plan" | jq -er .image)" = "${ENVOYOS_IMAGE:?select the matching release digest}"

ENVOYOS_BACKUP_ID=$(printf '%s' "$plan" | jq -er .backupId)
ENVOYOS_RECOVERY_TIME=$(printf '%s' "$plan" | jq -er .targetTime)
ENVOYOS_RECOVERY_TIMELINE=$(printf '%s' "$plan" | jq -er .timeline)
export ENVOYOS_BACKUP_ID ENVOYOS_RECOVERY_TIME ENVOYOS_RECOVERY_TIMELINE

reader recovery unpack "$id" /output/kit >&2
active=yes
cluster up -d --wait postgres >&2
cluster run --rm --no-deps -T --user "$(id -u):$(id -g)" operator recovery prepare "$id" >&2
cluster exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d envoyos \
  -c "select phase from recovery.isolation where id='installation'" | grep -qx restored
cluster exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d envoyos_engine \
  -c 'select 1' | grep -qx 1
healthy=true
