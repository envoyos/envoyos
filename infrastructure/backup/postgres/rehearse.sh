#!/bin/sh
set -eu
umask 077

directory=$(mktemp -d "$PWD/research/scratchpad/pg12-drill.XXXXXXXX")
project=envoyos-pg12-$(openssl rand -hex 6)
drill=infrastructure/backup/postgres/drill

export ENVOYOS_POSTGRES_BACKUP_IMAGE="$project:local"
export ENVOYOS_DRILL_DIRECTORY="$directory"
export ENVOYOS_DRILL_NETWORK="${project}-source_archive_egress"
export ENVOYOS_PGBACKREST_WRITER_FILE="$directory/repository.conf"
export ENVOYOS_PGBACKREST_READER_FILE="$directory/repository.conf"
ENVOYOS_DRILL_KEY=$(openssl rand -hex 24)
export ENVOYOS_DRILL_KEY

primary() {
  docker compose --env-file /dev/null -p "$project-source" \
    -f infrastructure/compose.yaml -f infrastructure/compose.backup.yaml -f "$drill/source.yaml" "$@"
}

recovered() {
  docker compose --env-file /dev/null -p "$project-restored" \
    -f infrastructure/backup/restore/compose.yaml -f "$drill/restore.yaml" "$@"
}

cleanup() {
  if [ -n "${ENVOYOS_RECOVERY_TIMELINE:-}" ]; then
    recovered down -v
  fi

  primary down -v
  docker image rm "$ENVOYOS_POSTGRES_BACKUP_IMAGE"
  rm -f "$directory"/password "$directory"/cert "$directory"/key "$directory"/repository.conf
  rmdir "$directory"
}

backup() {
  primary exec -T -u postgres postgres envoyos-backup "$@"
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
repo1-s3-bucket=envoyos
repo1-s3-endpoint=repository
repo1-s3-region=us-east-1
repo1-s3-uri-style=path
repo1-s3-key=envoyos
repo1-s3-key-secret=$ENVOYOS_DRILL_KEY
repo1-storage-ca-file=/run/secrets/drill_ca
repo1-cipher-type=aes-256-cbc
repo1-cipher-pass=$(openssl rand -hex 32)
io-timeout=3

[global:backup]
start-fast=y
CONFIG

chmod 444 "$directory/cert" "$directory/repository.conf"
docker build -t "$ENVOYOS_POSTGRES_BACKUP_IMAGE" infrastructure/backup/postgres
trap cleanup EXIT
primary up -d --wait postgres storage repository

backup init
primary exec -T -u postgres postgres psql -XwqAt -v ON_ERROR_STOP=1 -d envoyos \
  < infrastructure/postgres/provision.sql
sql primary envoyos_engine 'SET ROLE envoyos_engine; CREATE TABLE envoyos_engine.attempts (id int PRIMARY KEY)'

for database in envoyos envoyos_engine; do
  sql primary "$database" 'CREATE TABLE drill (label text PRIMARY KEY, committed_at timestamptz DEFAULT clock_timestamp())'
done

backup full
backup diff
sleep 1

for database in envoyos envoyos_engine; do
  sql primary "$database" "INSERT INTO drill VALUES ('before')"
done

target=$(sql primary envoyos "SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')")

for database in envoyos envoyos_engine; do
  sql primary "$database" "INSERT INTO drill VALUES ('after')"
done

primary stop repository
sql primary envoyos 'SELECT pg_switch_wal()'
unavailable=$(backup status)
printf '%s\n' "$unavailable" | jq -e '.healthy == false and .pending > 0'

primary start repository
backup check
point=$(backup checkpoint "$target")
printf '%s\n' "$point"

backup verify
backup status | jq -e '.healthy == true and .pending == 0'

ENVOYOS_BACKUP_ID=$(printf '%s\n' "$point" | jq -er .backupId)
ENVOYOS_RECOVERY_TIMELINE=$(printf '%s\n' "$point" | jq -er .timeline)
export ENVOYOS_BACKUP_ID ENVOYOS_RECOVERY_TIMELINE ENVOYOS_RECOVERY_TIME="$target"

if ! recovered up -d --wait postgres; then
  recovered logs
  exit 1
fi

for database in envoyos envoyos_engine; do
  test "$(sql recovered "$database" 'SELECT label FROM drill')" = before
  test "$(sql primary "$database" 'SELECT count(*) FROM drill')" = 2
done

sql recovered envoyos_engine 'SET ROLE envoyos_engine; INSERT INTO envoyos_engine.attempts VALUES (1)'
test "$(sql recovered envoyos "SELECT '[1,2]'::vector")" = '[1,2]'
test "$(sql recovered envoyos 'SHOW envoyos.isolated_restore')" = on
test "$(sql recovered envoyos 'SHOW archive_mode')" = off

echo 'Both restored databases contain only the earlier transaction. Source rows intact. Vector and isolation checks passed.'
