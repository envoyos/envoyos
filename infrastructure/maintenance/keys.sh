#!/bin/sh
# Only the offline maintenance job can read every service's credentials.
set -eu
umask 077
cd /keys
set -- admin/postgres_password migrate/migrator_password server/runtime_password server/engine_password server/vault backup/backup_password
if [ -f /database/.restore-required ] && [ -s /database/19/docker/PG_VERSION ] && [ -e /database/19/.verified ]; then
  rm /database/.restore-required /database/19/.verified
fi
if [ -f /database/.rotating ] || [ -f /database/.restore-required ]; then
  echo "Finish password rotation or recovery before starting the database." >&2
  exit 1
fi
if [ -f /database/.envoyos ]; then
  sha256sum --quiet -c /database/.envoyos || {
    echo "Installation keys changed or disappeared. Restore the matching recovery kit." >&2
    exit 1
  }
else
  if [ -n "$(ls -A /database)" ] || [ -n "$(ls -A /archive)" ] || [ -n "$(find . -type f -print -quit)" ]; then
    echo "Unpaired installation volumes. Restore the matching database and keys." >&2
    exit 1
  fi
  for file do
    value=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
    test "${#value}" -eq 64
    if [ "$file" = server/vault ]; then
      printf '{"current":"v1","keys":{"v1":"%s"}}\n' "$value" >"$file"
    else
      printf '%s' "$value" >"$file"
    fi
    chmod 444 "$file"
  done
  od -An -N32 -tx1 /dev/urandom | tr -d ' \n' >backup/archive_key
  cp backup/archive_key server/archive_key
  chmod 444 backup/archive_key server/archive_key
  set -- "$@" server/archive_key backup/archive_key
  sha256sum "$@" >/database/.envoyos.pending
  mv /database/.envoyos.pending /database/.envoyos
fi
if [ ! -s managed/evidence/generation ]; then
  cat /proc/sys/kernel/random/uuid >managed/evidence/generation
fi
sha256sum server/vault | cut -d' ' -f1 >managed/evidence/vault
chmod 755 managed/evidence
chmod 644 managed/evidence/generation managed/evidence/vault
chown postgres:postgres /reports /archive
chmod 755 /reports
chmod 700 /archive
