#!/bin/sh
set -eu
umask 077
cd /var/lib/postgresql
started=$(date +%s)
# Without saved settings there is no sealed destination, so nothing to copy and no credential to open.
if [ ! -s /providers/settings.json ]; then
  rm -f /reports/replica.json
  test "$1" != force
  exit
fi
source=$(cat last-snapshot)
# The settings file holds the sealed destination, so its digest changes whenever the destination does.
attempt="$source-$(sha256sum /providers/settings.json | cut -d' ' -f1)"
failures=0
if [ -s last-attempt ]; then
  read -r when key failures <last-attempt
  case "$failures" in ''|*[!0-9]*) failures=0 ;; esac
fi
if [ "$1" = auto ] && [ -s last-attempt ]; then
  # Back off after consecutive failures: 1, 2, 4, 8, 16, then 24 hours. A healthy copy runs daily.
  case "$failures" in
    0) delay=86400 ;;
    1) delay=3600 ;;
    2) delay=7200 ;;
    3) delay=14400 ;;
    4) delay=28800 ;;
    5) delay=57600 ;;
    *) delay=86400 ;;
  esac
  if [ "$attempt" = "$key" ] && [ "$((started-when))" -lt "$delay" ]; then exit 0; fi
fi

. /maintenance/repository.sh
if [ -z "$(field bucket)" ]; then
  rm -f /reports/replica.json
  # Remember the empty destination so idle passes skip the credentials until the settings or snapshot change.
  echo "$started $attempt 0" >last-attempt
  test "$1" != force
  exit
fi
local_repo=$RESTIC_REPOSITORY
use_replica
destination_id=$(printf '%s' "$RESTIC_REPOSITORY" | sha256sum | cut -d' ' -f1)
marker="replica-$destination_id"
last=0
oldest=0
prior=
if [ -s "$marker" ]; then
  read -r last prior oldest <"$marker"
fi
echo "$started $attempt $failures" >last-attempt
cache="/var/lib/postgresql/restic-cache/$destination_id"
receipt() {
  now=$(date +%s)
  printf '{"format":1,"at":%s000,"ok":%s,"last":%s,"oldest":%s,"snapshot":"%s","reason":"%s","duration":%s}\n' \
    "$now" "$1" "$last" "$oldest" "$source" "$2" "$((now-started))" >/reports/replica.tmp
  chmod 644 /reports/replica.tmp
  mv /reports/replica.tmp /reports/replica.json
}
trap 'echo "$started $attempt $((failures+1))" >last-attempt; receipt false repository' EXIT
test "$local_repo" = /archive/repository || { echo "Use the local repository for managed replication." >&2; exit 1; }
repo cat config >/dev/null 2>replica-error || {
  code=$?
  test "$code" = 10 && test ! -s "$marker" || exit 1
  repo init --copy-chunker-params --from-repo "$local_repo" --from-password-file "$RESTIC_PASSWORD_FILE"
}
repo copy --from-repo "$local_repo" --from-password-file "$RESTIC_PASSWORD_FILE" "$source"
repo snapshots --host envoyos --tag pg19 --json >replicas.json
remote=$(jq -er --arg source "$source" '[.[] | select(.original == $source or .id == $source)] | first.id // empty' replicas.json)
# Read one thirtieth of the packs per run, rotating by day of year, so every pack is read within 30 days.
# Check still lists every pack, so a missing pack fails the receipt. backup.sh check reads everything.
subset=$(( $(date -u +%j | sed 's/^0*//') % 30 + 1 ))
repo --cache-dir "$cache" check --with-cache --read-data-subset="$subset/30"
repo --cache-dir "$cache" dump "$remote" /var/lib/postgresql/recovery/manifest.json >replica-manifest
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
echo "$started $attempt 0" >last-attempt
receipt true none
