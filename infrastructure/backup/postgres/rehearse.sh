#!/bin/sh
set -eu
umask 077

directory=$(mktemp -d "$PWD/research/scratchpad/pg12-drill.XXXXXXXX")
project=workspace-pg12-$(openssl rand -hex 6)
drill=infrastructure/backup/postgres/drill

export POSTGRES_BACKUP_IMAGE="$project:local"
export DRILL_DIRECTORY="$directory"
export DRILL_NETWORK="${project}-source_archive_egress"
export PGBACKREST_WRITER_FILE="$directory/repository.conf"
export PGBACKREST_READER_FILE="$directory/repository.conf"
export PGBACKREST_RETENTION_FILE="$directory/repository.conf"
DRILL_KEY=$(openssl rand -hex 24)
export DRILL_KEY

primary() {
  docker compose --env-file /dev/null -p "$project-source" \
    -f infrastructure/compose.yaml -f infrastructure/backup/postgres.yaml -f "$drill/source.yaml" "$@"
}

recovered() {
  docker compose --env-file /dev/null -p "$project-restored" \
    -f infrastructure/backup/restore/compose.yaml -f "$drill/restore.yaml" "$@"
}

cleanup() {
  if [ -n "${RECOVERY_TIMELINE:-}" ]; then
    recovered down -v
  fi

  primary down -v
  docker image rm "$POSTGRES_BACKUP_IMAGE"
  rm -f "$directory"/preview "$directory"/password "$directory"/cert "$directory"/key "$directory"/repository.conf
  rmdir "$directory"
}

backup() {
  primary exec -T -u postgres postgres workspace-backup "$@"
}

sql() {
  "$1" exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d "$2" -c "$3"
}

openssl rand -hex 32 > "$directory/password"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=repository \
  -addext subjectAltName=DNS:repository -keyout "$directory/key" -out "$directory/cert"

cat > "$directory/repository.conf" <<CONFIG
[global]
repo1-type=s3
repo1-path=/test
repo1-s3-bucket=workspace
repo1-s3-endpoint=repository
repo1-s3-region=us-east-1
repo1-s3-uri-style=path
repo1-s3-key=workspace
repo1-s3-key-secret=$DRILL_KEY
repo1-storage-ca-file=/run/secrets/drill_ca
repo1-cipher-type=aes-256-cbc
repo1-cipher-pass=$(openssl rand -hex 32)
io-timeout=3

[global:backup]
start-fast=y
CONFIG

chmod 444 "$directory/cert" "$directory/repository.conf"
docker build -t "$POSTGRES_BACKUP_IMAGE" infrastructure/backup/postgres
trap cleanup EXIT
primary up -d --wait postgres storage repository

backup init
primary exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d workspace \
  < infrastructure/postgres/provision.sql
sql primary engine 'SET ROLE engine; CREATE TABLE engine.attempts (id int PRIMARY KEY)'

for database in workspace engine; do
  sql primary "$database" 'CREATE TABLE drill (label text PRIMARY KEY, committed_at timestamptz DEFAULT clock_timestamp())'
done

backup full
backup diff

# The administrative job must preview expiration and reject invalid limits before accessing the archive.
retention() {
  BACKUP_RETENTION_DAYS="$1" docker compose --env-file /dev/null -p "$project-admin" \
    -f infrastructure/backup/postgres/retention.yaml -f "$drill/retention.yaml" run --rm -T expire
}
retention 45 > "$directory/preview"
grep -q -- '--dry-run' "$directory/preview"
grep -q -- '--repo1-retention-full=45' "$directory/preview"
rm "$directory/preview"
if retention 0; then echo 'Accepted zero retention' >&2; exit 1; fi
sleep 1

for database in workspace engine; do
  sql primary "$database" "INSERT INTO drill VALUES ('before')"
done

target=$(sql primary workspace "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')")

for database in workspace engine; do
  sql primary "$database" "INSERT INTO drill VALUES ('after')"
done

primary stop repository
sql primary workspace 'SELECT pg_switch_wal()'
unavailable=$(backup status)
printf '%s\n' "$unavailable" | jq -e '.healthy == false and .pending > 0'

primary start repository
backup check
point=$(backup checkpoint "$target")
printf '%s\n' "$point"

backup verify
backup status | jq -e '.healthy == true and .pending == 0'

BACKUP_ID=$(printf '%s\n' "$point" | jq -er .backupId)
RECOVERY_TIMELINE=$(printf '%s\n' "$point" | jq -er .timeline)
export BACKUP_ID RECOVERY_TIMELINE RECOVERY_TIME="$target"

if ! recovered up -d --wait postgres; then
  recovered logs
  exit 1
fi

for database in workspace engine; do
  test "$(sql recovered "$database" 'SELECT label FROM drill')" = before
  test "$(sql primary "$database" 'SELECT count(*) FROM drill')" = 2
done

sql recovered engine 'SET ROLE engine; INSERT INTO engine.attempts VALUES (1)'
test "$(sql recovered workspace "SELECT '[1,2]'::vector")" = '[1,2]'
test "$(sql recovered workspace 'SHOW workspace.isolated_restore')" = on
test "$(sql recovered workspace 'SHOW archive_mode')" = off

echo 'Both restored databases contain only the earlier transaction. Source rows intact. Vector and isolation checks passed.'
