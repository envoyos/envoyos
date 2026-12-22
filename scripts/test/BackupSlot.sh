#!/bin/sh
# Check the backup day boundary in the maintenance image's base, which supplies its date and tzdata.
set -eu
image=$(sed -n 's/^FROM \(pgvector[^ ]*\) AS pgvector$/\1/p' infrastructure/images.Dockerfile)
slot() {
  docker run --rm --network none --entrypoint sh -e OS_BACKUP_ZONE="$1" -e OS_BACKUP_HOUR="$2" \
    -v "$PWD/infrastructure/maintenance/backup.sh:/backup.sh:ro" "$image" /backup.sh slot "$3"
}
expect() {
  actual=$(slot "$1" "$2" "$3")
  test "$actual" = "$4" || { echo "$1 at hour $2, $3: expected $4, got $actual" >&2; exit 1; }
}
# 02:00 in Kolkata is 20:30 UTC the evening before.
expect Asia/Kolkata 2 1797712140 20261219
expect Asia/Kolkata 2 1797712200 20261220
expect UTC 3 1797712200 20261219
if slot Mars/Olympus 3 1797712200 2>/dev/null; then echo "Accepted an unknown zone" >&2; exit 1; fi
if slot UTC 08 1797712200 2>/dev/null; then echo "Accepted a zero-padded hour" >&2; exit 1; fi
echo "Backup slots follow the owner's zone"
