#!/bin/sh
set -eu
umask 077
cd /var/lib/postgresql
. /maintenance/repository.sh
local_repo=$RESTIC_REPOSITORY
use_replica
started=$(date +%s)
destination_id=$(printf '%s' "$RESTIC_REPOSITORY" | sha256sum | cut -d' ' -f1)
marker="replica-$destination_id"
source=$(cat last-snapshot)
last=0
oldest=0
prior=
if [ -s "$marker" ]; then
  read -r last prior oldest <"$marker"
fi
attempt="$source-$destination_id-$(sha256sum /providers/settings.json | cut -d' ' -f1)"
if [ "$1" = auto ] && [ -s last-attempt ]; then
  read -r when key <last-attempt
  delay=3600
  if [ -s /reports/replica.json ] && jq -e '.ok' /reports/replica.json >/dev/null; then delay=86400; fi
  if [ "$attempt" = "$key" ] && [ "$((started-when))" -lt "$delay" ]; then exit 0; fi
fi
echo "$started $attempt" >last-attempt
receipt() {
  now=$(date +%s)
  printf '{"at":%s000,"ok":%s,"last":%s,"oldest":%s,"snapshot":"%s","reason":"%s","duration":%s}\n' \
    "$now" "$1" "$last" "$oldest" "$source" "$2" "$((now-started))" >/reports/replica.tmp
  chmod 644 /reports/replica.tmp
  mv /reports/replica.tmp /reports/replica.json
}
trap 'receipt false repository' EXIT
test "$local_repo" = /archive/repository || { echo "Use the local repository for managed replication." >&2; exit 1; }
repo cat config >/dev/null 2>replica-error || {
  code=$?
  test "$code" = 10 && test ! -s "$marker" || exit 1
  repo init --copy-chunker-params --from-repo "$local_repo" --from-password-file "$RESTIC_PASSWORD_FILE"
}
repo copy --from-repo "$local_repo" --from-password-file "$RESTIC_PASSWORD_FILE" "$source"
repo snapshots --host envoyos --tag pg19 --json >replicas.json
remote=$(jq -er --arg source "$source" '[.[] | select(.original == $source or .id == $source)] | first.id // empty' replicas.json)
# Verify encrypted packs independently of any cached copy. A missing pack must fail the receipt.
repo --no-cache check --read-data
repo --no-cache dump "$remote" /var/lib/postgresql/recovery/manifest.json >replica-manifest
jq -e '.complete' replica-manifest >/dev/null
last=$(jq -er .at replica-manifest)
if [ -s verified-id ] && [ "$source" = "$(cat verified-id)" ] && cmp -s /evidence/generation /evidence/saved; then
  jq -r --arg id "$remote" --arg prior "$prior" --argjson days "$(field days)" '
    sort_by(.time) | reverse | .[2:][] | select(.id != $id and .id != $prior and
      (.time[0:19]+"Z"|fromdateiso8601) < now-$days*86400) | .id' replicas.json >remote-expired
  if [ -s remote-expired ]; then
    xargs -r restic -o s3.bucket-lookup=path -o "s3.region=$region" forget --prune <remote-expired
    repo snapshots --host envoyos --tag pg19 --json >replicas.json
  fi
fi
oldest=$(jq -er 'min_by(.time).time[0:19]+"Z" | fromdateiso8601 * 1000' replicas.json)
echo "$last $remote $oldest" >"$marker.tmp"
mv "$marker.tmp" "$marker"
trap - EXIT
receipt true none
