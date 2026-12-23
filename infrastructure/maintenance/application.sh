#!/bin/sh
# Only encrypted bytes leave the exporter. The drill has no host socket or network.
set -eu
umask 077
cd /var/lib/postgresql
case "$1" in
  export)
    export PGHOST=/var/run/postgresql PGUSER=postgres
    # /tmp is a small tmpfs. The staging volume holds the dump, its copy in the tar and the age stream.
    work=$(mktemp -d -p /var/lib/postgresql)
    trap 'rm -rf "$work"' EXIT
    cd "$work"
    mkdir recovery
    name=$(node /maintenance/archive.mjs capture "$2")
    printf '%s' "$name" | grep -Eqx 'app_[a-f0-9]{32}' || { echo "Unexpected application database name." >&2; exit 1; }
    size=$(psql -XwAt -d postgres -c "SELECT pg_database_size('$name')/1024")
    free=$(df -Pk . | awk 'END {print $4}')
    test "$free" -ge "$((size*3+65536))" || { echo "Insufficient export space." >&2; exit 1; }
    pg_dump -w -Fc --no-owner --no-acl -f database.dump -d "$name"
    mv recovery/manifest.json manifest.json
    sha256sum database.dump manifest.json >checksums
    tar -cf application.tar database.dump manifest.json checksums
    age -r "$3" application.tar ;;
  verify)
    trap 'rm -f /tmp/identity' EXIT
    cat >/tmp/identity
    test "$(age-keygen -y /tmp/identity)" = "$2" || { echo "Recipient mismatch." >&2; exit 1; }
    age -d -i /tmp/identity -o application.tar /input.age
    rm /tmp/identity
    tar -xf application.tar --no-same-owner database.dump manifest.json checksums
    test -f database.dump && test -f manifest.json
    sha256sum database.dump manifest.json | cmp - checksums
    jq -e --arg slug "$3" '.version == 1 and (.catalogue.apps|length)==1 and .catalogue.apps[0].slug == $slug' manifest.json >/dev/null
    initdb -D sandbox --no-sync -U postgres >/dev/null
    pg_ctl -D sandbox -l /tmp/verify.log -o "-c listen_addresses='' -k /tmp" -w start >/dev/null
    trap 'pg_ctl -D sandbox -m immediate -w stop >/dev/null' EXIT
    export PGHOST=/tmp PGUSER=postgres
    psql -Xwq -v ON_ERROR_STOP=1 -c 'CREATE ROLE rehearsal; GRANT CREATE ON SCHEMA public TO rehearsal'
    pg_restore --exit-on-error --no-owner --no-acl --role=rehearsal -d postgres database.dump
    count=$(psql -XwAt -c "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")
    test "$count" -gt 0
    echo "Decrypted and restored $count tables in isolation." ;;
  *) exit 2 ;;
esac
