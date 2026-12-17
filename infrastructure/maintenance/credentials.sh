#!/bin/sh
# Run only from a private operator terminal. Never pass a password as an argument.
set -eu
umask 077
cd /keys
operation=$1
set -- admin/postgres_password migrate/migrator_password server/runtime_password server/engine_password server/vault backup/backup_password
case "$operation" in
  restore-kit)
    test -z "$(ls -A /database)" && test -z "$(find . -type f -print -quit)" || {
      echo "Recovery requires empty database and key volumes." >&2
      exit 1
    }
    age -d -o /tmp/keys.tar /kit.age
    tar -xpf /tmp/keys.tar managed providers
    touch managed/recovered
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
      case "$file" in */vault|backup/*) continue ;; esac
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
