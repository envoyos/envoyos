#!/bin/sh
set -eu
umask 077
cd /var/lib/postgresql
prefix=postgres
# A backup day starts at OS_BACKUP_HOUR in the owner's OS_BACKUP_ZONE. Prints the day of the given or current time.
slot() {
  zone=${OS_BACKUP_ZONE:-UTC} hour=${OS_BACKUP_HOUR:-3}
  test -f "/usr/share/zoneinfo/$zone" || { echo "Unknown OS_BACKUP_ZONE $zone" >&2; exit 2; }
  case "$hour" in ''|*[!0-9]*|0?*) echo "Invalid OS_BACKUP_HOUR" >&2; exit 2 ;; esac
  test "$hour" -le 23 || { echo "Invalid OS_BACKUP_HOUR" >&2; exit 2; }
  now=${1:-$(date +%s)}
  case "$now" in *[!0-9]*) echo "Give the time in seconds since 1970" >&2; exit 2 ;; esac
  TZ="$zone" date -d "@$(( now - hour * 3600 ))" +%Y%m%d
}

case "${1:-schedule}" in
  schedule)
    trap 'exit 0' TERM INT
    # Console reads when the next backup starts from this file. slot exits on an invalid hour or zone.
    slot >/dev/null
    printf '{"format":1,"hour":%s,"zone":"%s"}\n' "${OS_BACKUP_HOUR:-3}" "${OS_BACKUP_ZONE:-UTC}" >/reports/schedule.tmp
    chmod 644 /reports/schedule.tmp
    mv /reports/schedule.tmp /reports/schedule.json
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
  slot) slot "${2:-}"; exit ;;
  due|now|list|check|drill|recover|publish-files|replicate|points) ;;
  *) echo 'Use now, list, check, drill, recover or slot.' >&2; exit 2 ;;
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

# Leave memory for the live server. The Go runtime and the drill cluster each use
# bounded working sets, even when the host advertises many cores.
memory() {
  available=$(awk '/^MemAvailable:/ {print $2}' /proc/meminfo)
  if [ -r /sys/fs/cgroup/memory.max ]; then
    limit=$(cat /sys/fs/cgroup/memory.max)
    if [ "$limit" != max ]; then
      remaining=$(( (limit - $(cat /sys/fs/cgroup/memory.current)) / 1024 ))
      if [ "$remaining" -lt "$available" ]; then available=$remaining; fi
    fi
  fi
  test "$available" -ge 262144 || { echo "Recovery needs at least 256 MiB available memory." >&2; exit 1; }
}

export GOMEMLIMIT=128MiB GOMAXPROCS=2
started=$(date +%s)
operation=$(cat /proc/sys/kernel/random/uuid)
sandbox=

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
  printf '{"format":1,"operation":"%s","snapshot":"%s","at":%s000,"ok":%s,"last":%s,"duration":%s,"reason":"%s"}\n' \
    "$operation" "$id" "$now" "$1" "$((last*1000))" "$duration" "$reason" >"/reports/$stage.tmp"
  chmod 644 "/reports/$stage.tmp"
  mv "/reports/$stage.tmp" "/reports/$stage.json"
}
finish() {
  code=$?
  if [ "$code" != 0 ]; then report false; fi
  if [ -n "$sandbox" ]; then rm -rf "$sandbox"; rm -f rehearsals/current; fi
  # recovery/ is the archive cache. The next copy reuses it and clears its partial downloads.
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
region=${BACKUP_REGION:-auto}
case "$region" in *[!a-z0-9-]*) echo "Invalid BACKUP_REGION" >&2; exit 2 ;; esac
repo() { restic -o s3.bucket-lookup=path -o "s3.region=$region" "$@"; }

# Forget expired points. The latest and the last rehearsed points are always kept, so the archive still holds a
# point that restored. See retention.jq.
prune() {
  repo snapshots --host envoyos --tag pg19 --json >snapshots.json
  jq -r --arg latest "$(cat last-snapshot 2>/dev/null || true)" --arg prior "$(cat verified-id 2>/dev/null || true)" \
    -f /maintenance/retention.jq snapshots.json >expired
  # IDs are 64-hex, so word splitting is safe.
  if [ -s expired ]; then repo forget --prune $(cat expired); fi
  rm -f snapshots.json expired
}

# An idle pass exits here, before the repository helper starts Node to open the credentials.
if [ "$1" = due ] || [ "$1" = now ]; then
  if [ -f destination ] && [ "$(cat destination)" != "$RESTIC_REPOSITORY" ]; then
    rm -f completed last-drill last-success last-boundary last-snapshot last-size last-growth incomplete-at success-* duration-* verified-id /reports/restore.json /reports/inventory.json
  fi
  # An incomplete point is retried every 6 hours, not hourly, so retries do not flood the archive.
  if [ "$1" = due ] && [ -s incomplete-at ] && [ "$(($(date +%s) - $(cat incomplete-at)))" -lt 21600 ]; then
    exit 0
  fi
  if [ "$1" = due ] && [ -f completed ] && [ "$(cat completed)" = "$day" ] &&
    [ -s /reports/inventory.json ] && [ "$(jq -r .generation /reports/inventory.json)" = "$(cat /evidence/generation)" ]; then
    # replicate.sh opens the credentials only when a copy is due.
    sh /maintenance/replicate.sh auto || echo 'Off-site backup pending.' >&2
    exit 0
  fi
fi

# The repository helper opens credentials through a private pipe.
. /maintenance/repository.sh
case "$1" in
  replicate) replicate force; exit ;;
  points) points; exit ;;
esac

if [ "$1" = publish-files ]; then
  cd restored
  inventory publish
  exit 0
fi
if [ "$1" = list ]; then repo snapshots --json; exit; fi

reason=space
memory
reason=repository
if [ "$1" = drill ] || [ "$1" = recover ]; then
  id=${2:-$(cat last-snapshot)}
  test "${#id}" = 64 && echo "$id" | grep -Eq '^[0-9a-f]{64}$' || exit 2
  if [ "$1" = recover ]; then
    target=/restore/19/docker
    test ! -e "$target" || { echo "Recovery requires an empty target." >&2; exit 1; }
    # Remove only what this run creates, so a failed recovery can be retried.
    trap 'code=$?; if [ "$code" != 0 ]; then rm -rf "$target" recovering; fi; exit "$code"' EXIT
  else
    # The installation lock excludes any live drill. Clean up an interrupted
    # rehearsal only if the durable marker identifies its private directory.
    mkdir -p rehearsals
    if [ -s rehearsals/current ]; then
      prior=$(cat rehearsals/current)
      printf '%s' "$prior" | grep -Eq '^[0-9a-f-]{36}$' || exit 1
      rm -rf "rehearsals/$prior"
    fi
    sandbox="rehearsals/$operation"
    echo "$operation" >rehearsals/next
    mv rehearsals/next rehearsals/current
    mkdir "$sandbox"
    target="$PWD/$sandbox/data"
  fi
  # Restore archived objects beside the cache in recovery/, never into it.
  unpacked=${sandbox:-recovering}
  repo --no-lock stats --json "$id" > restore-size
  required=$(jq -er '.total_size/1024 | ceil' restore-size)
  reason=space
  space /var/lib/postgresql "$((required+65536))"
  if [ "$1" = recover ]; then
    space /restore "$((required+65536))"
  fi
  reason=repository
  rm -rf recovering
  mkdir -p "$unpacked"
  repo --no-lock restore "$id:/var/lib/postgresql/recovery" --target "$unpacked/recovery" --verify
  restored_inventory() { (cd "$unpacked" && inventory "$@"); }
  reason=kit
  test "$(jq -er .kit.generation "$unpacked/recovery/manifest.json")" = "$(cat /evidence/generation)" || {
    echo "Stale kit. Choose a matching kit and snapshot." >&2; exit 1;
  }
  reason=objects
  restored_inventory verify
  if [ "$1" = recover ]; then
    if [ -d /restore-files ]; then
      reason=space
      bytes=$(jq -er '[.objects[].bytes] | add // 0' "$unpacked/recovery/manifest.json")
      space /restore-files "$((bytes/1024+65536))"
    fi
    reason=objects
    restored_inventory rehydrate
  fi
  reason=database
  repo --no-lock restore "$id:/var/lib/postgresql/snapshot" --target "$target" --verify
  chmod 700 "$target"
  pg_verifybackup "$target"
  # No network listener or inherited archive/replication commands during inspection.
  pg_ctl -D "$target" -l /tmp/drill.log -o "-c listen_addresses='' -c archive_mode=off -c shared_buffers=32MB -c max_logical_replication_workers=0 -c autovacuum=off -c shared_preload_libraries='' -k /tmp" -w start
  trap 'pg_ctl -D "$target" -m fast -w stop || exit 1; if [ "$1" = drill ]; then report false; rm -rf "$sandbox"; rm -f rehearsals/current; else rm -rf "$target" recovering; fi; exit 1' EXIT
  reason=permissions
  restored_inventory cluster
  if [ "$1" = recover ] && [ "${RECOVERY_LOCAL:-}" = 1 ]; then
    # Only this fresh, private restore is writable. Quarantine before it can
    # boot and retire references to the original host's staging and copies.
    psql -Xwq -h /tmp -U postgres -d workspace -v ON_ERROR_STOP=1 -v point="$id" <<'SQL'
BEGIN;
ALTER DATABASE workspace SET workspace.isolated_restore = 'on';
ALTER DATABASE workspace SET workspace.restored_from = :'point';
UPDATE storage.placement SET destination='local', state='ready', revision=gen_random_uuid(), blocked_until=NULL, reason=NULL;
UPDATE storage.moves SET state='closed', retain_until=NULL;
UPDATE storage.blobs SET location='local' WHERE location='primary' AND deleted_at IS NULL;
UPDATE storage.blobs SET reclaimed_at=floor(extract(epoch FROM now())*1000)
  WHERE location='primary' AND deleted_at IS NOT NULL AND reclaimed_at IS NULL;
UPDATE storage.uploads SET state='aborted' WHERE state='pending';
UPDATE storage.uploads SET cleaned_at=floor(extract(epoch FROM now())*1000), candidate_key=NULL WHERE cleaned_at IS NULL;
COMMIT;
SQL
  fi
  pg_ctl -D "$target" -m fast -w stop
  trap - EXIT
  if [ "$1" = recover ]; then
    if [ "${RECOVERY_REMOTE:-}" = 1 ] && [ "${RECOVERY_LOCAL:-}" = 1 ]; then
      rm -rf recovering
    else
      mkdir -p restored
      mv recovering/recovery restored/
      rmdir recovering
    fi
    touch /restore/19/.verified
    echo "Verified cluster, kit generation, object copies and application permissions. Services remain stopped."
    exit 0
  fi
  trap finish EXIT
  rm -rf "$sandbox"
  rm -f rehearsals/current
  sandbox=
  # A restore of the latest snapshot under the saved kit becomes the proof that retention always keeps.
  if [ "$id" = "$(cat last-snapshot)" ] && cmp -s /evidence/generation /evidence/saved; then
    reason=repository
    prune
    echo "$id" >verified-id
    # The next scheduled copy can now apply retention to the rehearsed point.
    rm -f last-attempt
  fi
  if [ "$id" = "$(cat last-snapshot)" ]; then date +%s >last-drill; fi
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
rm -rf snapshot
mkdir -p recovery
reason=objects
objects=$(inventory capture)
reason=space
estimate=$(psql -XwAt -h /var/run/postgresql -U postgres -d postgres -c 'SELECT ceil(sum(pg_database_size(oid))/1024) + 65536 FROM pg_database')
estimate=$((estimate+objects))
space /var/lib/postgresql "$((estimate*2))"
if [ -z "${BACKUP_BUCKET:-}" ]; then
  limit=${BACKUP_MAX_MB:-32768}
  case "$limit" in ''|*[!0-9]*|0*|??????????*) echo "Invalid BACKUP_MAX_MB" >&2; exit 2 ;; esac
  # Retention runs here too, not only after a drill, so a full archive makes room instead of stopping backups.
  reason=repository
  prune
  reason=budget
  used=$(du -sk /archive | cut -f1)
  # restic stores only new chunks: expect the growth since the last point, or the last measured growth if larger.
  growth=$estimate
  if [ -s last-size ]; then growth=$((estimate - $(cat last-size))); fi
  if [ -s last-growth ] && [ "$(cat last-growth)" -gt "$growth" ]; then growth=$(cat last-growth); fi
  if [ "$growth" -lt 0 ]; then growth=0; fi
  test "$((used+growth))" -le "$((limit*1024))" || {
    echo "Local archive budget exceeded after pruning. Increase BACKUP_MAX_MB or use off-host backups." >&2; exit 1;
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
if [ -z "${BACKUP_BUCKET:-}" ]; then echo "$(($(du -sk /archive | cut -f1) - used))" >last-growth; fi
repo check
if [ "$coverage" != incomplete ]; then
  rm -f incomplete-at
  echo "$id" >last-snapshot
  jq -er .at recovery/manifest.json >last-boundary
  report true
else
  date +%s >incomplete-at
  reason=objects
  report false
fi
reason=repository
stage=check
repo stats --mode raw-data --json >stats.json
bytes=$(sed -n 's/.*"total_size": *\([0-9]*\).*/\1/p' stats.json)
case "$bytes" in ''|*[!0-9]*) exit 1 ;; esac
remote=0
if [ -n "${BACKUP_BUCKET:-}" ]; then remote=1; fi
psql -XwAt -v ON_ERROR_STOP=1 -h /var/run/postgresql -U postgres -d workspace > /reports/inventory.tmp <<SQL
SELECT json_build_object('format', 1, 'at', floor(extract(epoch FROM now())*1000)::bigint, 'bytes', $bytes, 'remote', $remote,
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
       listed:$m[0].listed, release:$m[0].kit.release}' /reports/inventory.tmp >/reports/score.tmp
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
replicate auto || echo 'Off-site backup pending.' >&2
