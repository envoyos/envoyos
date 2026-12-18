#!/bin/sh
# Sourced with backup.lock held. The live vault never enters this container.
config=$(node /maintenance/archive.mjs credentials)
field() { printf '%s' "$config" | jq -er --arg name "$1" '.[$name] // ""'; }

if [ -n "$(field sourceBucket)" ] && [ -z "${BACKUP_OBJECT_BUCKET:-}" ]; then
  BACKUP_OBJECT_BUCKET=$(field sourceBucket)
  BACKUP_OBJECT_REGION=$(field sourceRegion)
  BACKUP_OBJECT_ENDPOINT=$(field sourceEndpoint)
  BACKUP_OBJECT_ACCESS_KEY_ID=$(field sourceAccess)
  BACKUP_OBJECT_SECRET_ACCESS_KEY=$(field sourceSecret)
  export BACKUP_OBJECT_BUCKET BACKUP_OBJECT_REGION BACKUP_OBJECT_ENDPOINT
  export BACKUP_OBJECT_ACCESS_KEY_ID BACKUP_OBJECT_SECRET_ACCESS_KEY
fi

use_replica() {
  test -n "$(field bucket)" || { echo "No managed backup destination." >&2; exit 1; }
  AWS_ACCESS_KEY_ID=$(field access)
  AWS_SECRET_ACCESS_KEY=$(field secret)
  region=$(field region)
  RESTIC_REPOSITORY="s3:$(field endpoint)/$(field bucket)/recovery"
  export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY RESTIC_REPOSITORY
  repo() { restic -o s3.bucket-lookup=path -o "s3.region=$region" "$@"; }
}

if [ "${RECOVERY_REMOTE:-0}" = 1 ]; then use_replica; fi

points() {
  repo --no-lock snapshots --host envoyos --tag pg19 --json >point-list
  jq -r 'sort_by(.time) | reverse | .[] | select(.tags | index("incomplete") | not) | .id' point-list >point-ids
  : >point-results
  while read -r point; do
    repo --no-lock dump "$point" /var/lib/postgresql/recovery/manifest.json >point-manifest
    jq -ec --arg id "$point" 'select(.complete) | {id:$id,at,apps:[.catalogue.apps[]|{slug,version,digest}],
      bytes:([.objects[].bytes]|add // 0),generation:.kit.generation}' point-manifest >>point-results
  done <point-ids
  jq -s . point-results
  rm -f point-results point-list point-ids point-manifest
}

replicate() {
  if [ -z "$(field bucket)" ]; then
    rm -f /reports/replica.json
    test "$1" != force
    return
  fi
  # A separate shell keeps set -e effective when automatic replication fails.
  sh /maintenance/replicate.sh "$1"
}
