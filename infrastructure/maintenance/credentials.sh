#!/bin/sh
# Run only from a private operator terminal. Never pass a password as an argument.
set -eu
umask 077
cd /keys
operation=$1
set -- admin/postgres_password migrate/migrator_password server/runtime_password server/engine_password server/vault backup/backup_password server/archive_key backup/archive_key
case "$operation" in
  restore-kit|restore-browser-kit)
    test -z "$(ls -A /database)" && test -z "$(find . -type f -print -quit)" || {
      echo "Recovery requires empty database and key volumes." >&2
      exit 1
    }
    if [ "$operation" = restore-browser-kit ]; then
      cat >/tmp/keys.tar
    else
      age -d -o /tmp/keys.tar /kit.age
    fi
    # Both paths extract as root, so a swapped kit must not write links or paths outside the key volumes.
    sh /maintenance/check-kit.sh /tmp/keys.tar
    test -d /restore-files && test -z "$(ls -A /restore-files)" || { echo "Recovery requires empty file storage." >&2; exit 1; }
    tar -xpf /tmp/keys.tar managed providers
    : >managed/recovered
    chown postgres:postgres /restore-files
    chmod 700 /restore-files
    rm -f managed/kit-saved
    for file do
      tar -xOf /tmp/keys.tar "$file" >"$file.tmp"
      mv "$file.tmp" "$file"
      test -s "$file"
      chmod 444 "$file"
    done
    mkdir /database/19
    chown postgres:postgres /database/19 /reports /archive
    chmod 700 /archive
    chmod 755 /reports
    sha256sum "$@" >/database/.envoyos
    touch /database/.restore-required
    echo "Keys imported. Recover the matching database snapshot before starting." ;;
  finish-recovery)
    export PGHOST=/var/run/postgresql PGUSER=postgres PGDATABASE=workspace
    point=$(psql -XwAt -v ON_ERROR_STOP=1 -c "SELECT current_setting('workspace.restored_from',true)
      FROM recovery.isolation WHERE phase='released' AND current_setting('workspace.isolated_restore',true)='on'
      AND replace(point::text,'-','') = left(current_setting('workspace.restored_from',true),32)")
    test "${#point}" = 64 && test "$point" = "$(cat managed/recovered)" || {
      echo "Verify the restored apps and owner first." >&2; exit 1;
    }
    chown -R 1000:1000 /restore-files
    find /restore-files -type d -exec chmod 0750 {} +
    find /restore-files -type f -exec chmod 0640 {} +
    rm -f providers/settings.json managed/configuration.applied managed/configuration.pending \
      managed/evidence/managed-storage managed/evidence/saved managed/updates.json
    cat /proc/sys/kernel/random/uuid >managed/evidence/generation
    chmod 644 managed/evidence/generation
    psql -Xw -v ON_ERROR_STOP=1 -c 'BEGIN; ALTER DATABASE workspace RESET workspace.isolated_restore; ALTER DATABASE workspace RESET workspace.restored_from; COMMIT;'
    echo "Recovery complete. Reconnect providers and repair apps individually." ;;
  rotate)
    # A prepared password survives interruption between ALTER ROLE and file replacement.
    test ! -t 0 || { echo "Use run -T for rotation." >&2; exit 1; }
    export PGHOST=/var/run/postgresql PGUSER=postgres PGDATABASE=postgres
    test "$(psql -XwAtc "SELECT count(*) FROM pg_stat_activity WHERE usename IN ('runtime','engine','migrator')")" = 0 ||
      { echo "Stop the server and migrations before rotation." >&2; exit 1; }
    if [ ! -e /database/.rotating ]; then
      sha256sum --quiet -c /database/.envoyos
      touch /database/.rotating
    fi
    for file do
      case "$file" in */vault|*/archive_key|backup/*) continue ;; esac
      role=${file#*/}
      role=${role%_password}
      if [ ! -e "$file.next" ]; then
        od -An -N32 -tx1 /dev/urandom | tr -d ' \n' >"$file.tmp"
        test "$(wc -c <"$file.tmp")" -eq 64
        mv "$file.tmp" "$file.next"
      fi
      value=$(cat "$file.next")
      printf '%s\n%s\n' "$value" "$value" | psql -Xw -v ON_ERROR_STOP=1 -c "\\password $role"
      chmod 444 "$file.next"
      mv "$file.next" "$file"
    done
    sha256sum "$@" >/database/.envoyos.pending
    mv /database/.envoyos.pending /database/.envoyos
    cat /proc/sys/kernel/random/uuid >managed/evidence/generation
    chmod 644 managed/evidence/generation
    rm /database/.rotating
    echo "Database passwords rotated. Recreate the server and save a new kit and snapshot." ;;
  *) exit 2 ;;
esac
