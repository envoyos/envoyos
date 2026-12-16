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
  due|now|list|check|drill|recover) ;;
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

stage=snapshot
id=
report() {
  printf '{"snapshot":"%s","at":%s000,"ok":%s}\n' "$id" "$(date +%s)" "$1" >"/reports/$stage.tmp"
  chmod 644 "/reports/$stage.tmp"
  mv "/reports/$stage.tmp" "/reports/$stage.json"
}
finish() {
  code=$?
  if [ "$code" != 0 ]; then report false; fi
  rm -rf snapshot backup-result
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

if [ "$1" = list ]; then repo snapshots --json; exit; fi
if [ "$1" = due ] || [ "$1" = now ]; then
  if [ -f destination ] && [ "$(cat destination)" != "$RESTIC_REPOSITORY" ]; then
    rm -f completed last-drill last-success /reports/restore.json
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
  if [ "$1" = drill ]; then
    space /var/lib/postgresql "$(cat last-size)"
  fi
  repo restore "$id:/var/lib/postgresql/snapshot" --target "$target" --verify
  chmod 700 "$target"
  pg_verifybackup "$target"
  if [ "$1" = recover ]; then
    touch /restore/19/.verified
    exit 0
  fi
  # Only a private Unix socket. Never start a second network listener.
  pg_ctl -D "$target" -l /tmp/drill.log -o "-c listen_addresses='' -k /tmp" -w start
  trap 'code=$?; pg_ctl -D "$target" -m fast -w stop || code=1; report false; exit "$code"' EXIT
  databases=$(psql -XwAt -h /tmp -U postgres -d postgres -c "SELECT datname FROM pg_database WHERE datname ~ '^app_[0-9a-f]{32}$'")
  for database in workspace engine $databases; do
    count=$(psql -XwAt -h /tmp -U postgres -d "$database" -c "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")
    test "$count" -gt 0 || exit 1
  done
  pg_ctl -D "$target" -m fast -w stop
  trap finish EXIT
  rm -rf "$target"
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
  if [ -s last-snapshot ] && { [ ! -s destination ] || [ "$(cat destination)" = "$RESTIC_REPOSITORY" ]; }; then echo "Backup repository missing." >&2; exit 1; fi
  repo init
}

echo "Starting PostgreSQL cluster backup at $(date -u)"
rm -rf snapshot
estimate=$(psql -XwAt -h /var/run/postgresql -U postgres -d postgres -c 'SELECT ceil(sum(pg_database_size(oid))/1024) + 65536 FROM pg_database')
space /var/lib/postgresql "$estimate"
pg_basebackup -h /var/run/postgresql -U postgres -w -D snapshot -X stream --checkpoint=fast --manifest-checksums=SHA256
pg_verifybackup snapshot
size=$(du -sk snapshot | cut -f1)
if [ -z "${BACKUP_BUCKET:-}" ]; then space /archive "$size"; fi
repo backup --json --host envoyos --tag pg19 /var/lib/postgresql/snapshot >backup-result
id=$(sed -n 's/.*"snapshot_id": *"\([a-f0-9]\{64\}\)".*/\1/p' backup-result)
test "${#id}" -eq 64
echo "$RESTIC_REPOSITORY" >destination
echo "$size" >last-size
echo "$id" >last-snapshot
report true
stage=check
repo check
repo forget --host envoyos --tag pg19 --keep-last 2 --keep-daily 14 --keep-weekly 8 --keep-monthly 6 --prune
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
chmod 644 /reports/inventory.tmp
mv /reports/inventory.tmp /reports/inventory.json
report true
date +%s >last-success.tmp
mv last-success.tmp last-success
echo "$day" >completed
echo "Completed PostgreSQL cluster backup at $(date -u)"
