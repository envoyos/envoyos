#!/bin/sh
set -eu
umask 077
cd /var/lib/postgresql
prefix=postgres
# UTC day boundary shifted to 21:00 UTC (02:30 IST).
slot() { echo "$(( ($(date +%s) + 10800) / 86400 ))"; }

case "${1:-schedule}" in
  schedule)
    trap 'exit 0' TERM INT
    while :; do
      if ! sh "$0" due; then
        echo "PostgreSQL backup failed. Retrying in 1 hour." >&2
        sleep 3600 &
      elif [ ! -s last-drill ] || [ "$(($(date +%s) - $(cat last-drill)))" -ge 604800 ]; then
        if sh "$0" drill; then
          sleep 60 &
        else
          echo "Recovery drill failed. Retrying in 1 hour." >&2
          sleep 3600 &
        fi
      else
        sleep 60 &
      fi
      wait "$!"
    done ;;
  health)
    test -s last-success && test "$(($(date +%s) - $(cat last-success)))" -lt 93600
    exit $? ;;
  due|now|list|check|drill|recover|publish-files) ;;
  *) echo 'Use now, list, check, drill or recover.' >&2; exit 2 ;;
esac

exec 9>backup.lock
flock -n 9 || { echo 'Another backup operation is running.' >&2; exit 1; }
day=$(slot)

space() {
  reserve=${BACKUP_RESERVE_MB:-1024}
  case "$reserve" in ''|*[!0-9]*|0?*) echo "Invalid BACKUP_RESERVE_MB" >&2; exit 2 ;; esac
  test "$reserve" -le 1000000000 || exit 2
  free=$(df -Pk "$1" | awk 'END {print $4}')
  if [ "$free" -lt "$((reserve * 1024 + $2))" ]; then
    echo "Insufficient free space on $1. Check the backup destination and BACKUP_RESERVE_MB." >&2
    exit 1
  fi
}

started=$(date +%s)
reason=repository
inventory() { node /maintenance/archive.mjs "$@"; }
stage=snapshot
id=
report() {
  now=$(date +%s)
  if [ "$1" = true ]; then
    printf '%s' "$now" >"success-$stage"
    echo "$((now-started))" >"duration-$stage"
    reason=none
  fi
  duration=$(cat "duration-$stage" 2>/dev/null || echo 0)
  last=0
  if [ -s "success-$stage" ]; then last=$(cat "success-$stage"); fi
  printf '{"snapshot":"%s","at":%s000,"ok":%s,"last":%s,"duration":%s,"reason":"%s"}\n' \
    "$id" "$now" "$1" "$((last*1000))" "$duration" "$reason" >"/reports/$stage.tmp"
  chmod 644 "/reports/$stage.tmp"
  mv "/reports/$stage.tmp" "/reports/$stage.json"
}
finish() {
  code=$?
  if [ "$code" != 0 ]; then report false; fi
  rm -rf snapshot recovery backup-result
  exit "$code"
}
if [ "$1" = check ]; then stage=check; fi
case "$1" in
  drill) stage=restore; trap finish EXIT ;;
  now|due|check) trap finish EXIT ;;
esac

export RESTIC_PASSWORD_FILE=/keys/backup/backup_password
export RESTIC_REPOSITORY=/archive/repository
if [ -n "${BACKUP_BUCKET:-}${BACKUP_ENDPOINT:-}${BACKUP_ACCESS_KEY_ID:-}${BACKUP_SECRET_ACCESS_KEY:-}" ]; then
  : "${BACKUP_BUCKET:?}" "${BACKUP_ENDPOINT:?}" "${BACKUP_ACCESS_KEY_ID:?}" "${BACKUP_SECRET_ACCESS_KEY:?}"
  test "$BACKUP_BUCKET" != "${STORAGE_BUCKET:-}" || { echo "Use a separate backup bucket." >&2; exit 1; }
  case "$BACKUP_ENDPOINT" in https://*) ;; *) exit 2 ;; esac
  export AWS_ACCESS_KEY_ID="$BACKUP_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_SECRET_ACCESS_KEY"
  export RESTIC_REPOSITORY="s3:$BACKUP_ENDPOINT/$BACKUP_BUCKET/$prefix"
fi
export TMPDIR=/var/lib/postgresql
export RESTIC_CACHE_DIR=/var/lib/postgresql/cache
repo() { restic -o s3.bucket-lookup=path -o s3.region=auto "$@"; }

if [ "$1" = publish-files ]; then
  cd restored
  inventory publish
  exit 0
fi
if [ "$1" = list ]; then repo snapshots --json; exit; fi
if [ "$1" = due ] || [ "$1" = now ]; then
  if [ -f destination ] && [ "$(cat destination)" != "$RESTIC_REPOSITORY" ]; then
    rm -f completed last-drill last-success last-boundary last-snapshot success-* duration-* verified-id /reports/restore.json /reports/inventory.json
  fi
  if [ "$1" = due ] && [ -f completed ] && [ "$(cat completed)" = "$day" ]; then exit 0; fi
fi

if [ "$1" = drill ] || [ "$1" = recover ]; then
  id=${2:-$(cat last-snapshot)}
  test "${#id}" = 64 && echo "$id" | grep -Eq '^[0-9a-f]{64}$' || exit 2
  target=/var/lib/postgresql/drill
  if [ "$1" = recover ]; then
    target=/restore/19/docker
    test ! -e "$target" || { echo "Recovery requires an empty target." >&2; exit 1; }
  else
    rm -rf "$target"
  fi
  repo --no-lock stats --json "$id" > restore-size
  required=$(jq -er '.total_size/1024 | ceil' restore-size)
  reason=space
  space /var/lib/postgresql "$((required+65536))"
  if [ "$1" = recover ]; then space /restore "$((required+65536))"; fi
  reason=repository
  rm -rf recovery
  repo --no-lock restore "$id:/var/lib/postgresql/recovery" --target recovery --verify
  reason=kit
  test "$(jq -er .kit.generation recovery/manifest.json)" = "$(cat /evidence/generation)" || {
    echo "Stale kit. Choose a matching kit and snapshot." >&2; exit 1;
  }
  reason=objects
  inventory verify
  reason=database
  repo --no-lock restore "$id:/var/lib/postgresql/snapshot" --target "$target" --verify
  chmod 700 "$target"
  pg_verifybackup "$target"
  # No network listener or inherited archive/replication commands during inspection.
  pg_ctl -D "$target" -l /tmp/drill.log -o "-c listen_addresses='' -c archive_mode=off -k /tmp" -w start
  trap 'pg_ctl -D "$target" -m fast -w stop || :; if [ "$1" = drill ]; then report false; fi; exit 1' EXIT
  reason=permissions
  inventory cluster
  pg_ctl -D "$target" -m fast -w stop
  trap - EXIT
  if [ "$1" = recover ]; then
    mkdir restored
    mv recovery restored/
    touch /restore/19/.verified
    echo "Verified cluster, kit generation, object copies and application permissions. Services remain stopped."
    exit 0
  fi
  trap finish EXIT
  rm -rf "$target"
  # Forget only after a successful restore of the latest snapshot. Preserve the prior proof too.
  if [ "$id" = "$(cat last-snapshot)" ] && cmp -s /evidence/generation /evidence/saved; then
    reason=repository
    previous=$(cat verified-id 2>/dev/null || echo "$id")
    repo snapshots --host envoyos --tag pg19 --json >snapshots.json
    jq -r --arg id "$id" --arg prior "$previous" '
      sort_by(.time) | reverse | to_entries[] |
      select(.value.id != $id and .value.id != $prior and
        (.key >= 14 or (.value.time[0:19]+"Z"|fromdateiso8601) < now-30*86400)) | .value.id' snapshots.json >expired
    if [ -s expired ]; then xargs -r restic -o s3.bucket-lookup=path -o s3.region=auto forget --prune <expired; fi
    echo "$id" >verified-id
  fi
  date +%s >last-drill
  report true
  exit 0
fi

if [ "$1" = check ]; then
  id=$(cat last-snapshot)
  repo check --read-data
  report true
  exit 0
fi

# Initialize only when restic reports a missing repository, never on an authentication error.
repo cat config >/dev/null 2>open-error || {
  code=$?
  if [ "$code" -ne 10 ]; then cat open-error >&2; exit "$code"; fi
  if [ -s destination ] && [ "$(cat destination)" = "$RESTIC_REPOSITORY" ]; then echo "Backup repository missing." >&2; exit 1; fi
  repo init
}

echo "Starting PostgreSQL cluster backup at $(date -u)"
rm -rf snapshot recovery
mkdir recovery
reason=objects
objects=$(inventory capture)
reason=space
estimate=$(psql -XwAt -h /var/run/postgresql -U postgres -d postgres -c 'SELECT ceil(sum(pg_database_size(oid))/1024) + 65536 FROM pg_database')
estimate=$((estimate+objects))
space /var/lib/postgresql "$((estimate*2))"
if [ -z "${BACKUP_BUCKET:-}" ]; then
  limit=${BACKUP_MAX_MB:-32768}
  case "$limit" in ''|*[!0-9]*|0*|??????????*) echo "Invalid BACKUP_MAX_MB" >&2; exit 2 ;; esac
  used=$(du -sk /archive | cut -f1)
  test "$((used+estimate))" -le "$((limit*1024))" || {
    echo "Local archive budget exceeded. Increase BACKUP_MAX_MB or use off-host backups." >&2; exit 1;
  }
fi
reason=database
pg_basebackup -h /var/run/postgresql -U postgres -w -D snapshot -X stream --checkpoint=fast --manifest-checksums=SHA256
pg_verifybackup snapshot
reason=objects
inventory copy
size=$(du -sk snapshot recovery | awk '{s+=$1} END{print s}')
reason=space
if [ -z "${BACKUP_BUCKET:-}" ]; then space /archive "$size"; fi
reason=repository
coverage=incomplete
if jq -e .complete recovery/manifest.json >/dev/null; then
  coverage=database
  if jq -e .listed recovery/manifest.json >/dev/null; then coverage=objects; fi
fi
repo backup --json --host envoyos --tag pg19 --tag "$coverage" /var/lib/postgresql/snapshot /var/lib/postgresql/recovery >backup-result
id=$(sed -n 's/.*"snapshot_id": *"\([a-f0-9]\{64\}\)".*/\1/p' backup-result)
test "${#id}" -eq 64
echo "$RESTIC_REPOSITORY" >destination
echo "$size" >last-size
if [ "$coverage" != incomplete ]; then
  echo "$id" >last-snapshot
  jq -er .at recovery/manifest.json >last-boundary
  report true
else
  reason=objects
  report false
fi
reason=repository
stage=check
repo check
repo stats --mode raw-data --json >stats.json
bytes=$(sed -n 's/.*"total_size": *\([0-9]*\).*/\1/p' stats.json)
case "$bytes" in ''|*[!0-9]*) exit 1 ;; esac
remote=0
if [ -n "${BACKUP_BUCKET:-}" ]; then remote=1; fi
psql -XwAt -v ON_ERROR_STOP=1 -h /var/run/postgresql -U postgres -d workspace > /reports/inventory.tmp <<SQL
SELECT json_build_object('at', floor(extract(epoch FROM now())*1000)::bigint, 'bytes', $bytes, 'remote', $remote,
  'databases', json_agg(json_build_object('name', coalesce(i.slug, d.datname), 'bytes', pg_database_size(d.oid),
    'connections', pg_stat_get_db_numbackends(d.oid)) ORDER BY d.datname))
FROM pg_database d LEFT JOIN core.installations i ON 'app_' || replace(i.id::text,'-','') = d.datname
WHERE d.datname IN ('workspace','engine') OR d.datname ~ '^app_[a-f0-9]{32}$';
SQL
boundary=$(cat last-boundary 2>/dev/null || echo 0)
jq --slurpfile m recovery/manifest.json --arg id "$id" --argjson boundary "$boundary" '
  . + {snapshot:$id, boundary:$boundary, generation:$m[0].kit.generation,
       points:$m[0].history.pointBytes, expected:$m[0].expected, copied:($m[0].objects|length),
       objectBytes:([$m[0].objects[].bytes]|add // 0), complete:$m[0].complete,
       listed:$m[0].listed}' /reports/inventory.tmp >/reports/score.tmp
mv /reports/score.tmp /reports/inventory.tmp
chmod 644 /reports/inventory.tmp
mv /reports/inventory.tmp /reports/inventory.json
report true
if [ "$coverage" = incomplete ]; then
  stage=snapshot
  reason=objects
  exit 1
fi
date +%s >last-success.tmp
mv last-success.tmp last-success
echo "$day" >completed
echo "Completed PostgreSQL cluster backup at $(date -u)"
