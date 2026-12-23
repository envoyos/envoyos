#!/bin/sh
# Rehearse in two disposable projects. Pass the digest-pinned maintenance image built from this branch.
set -eu
umask 077
root=$PWD
mkdir -p research/scratchpad
work=$(mktemp -d "$root/research/scratchpad/recover.XXXXXXXX")
export MAINTENANCE_IMAGE="${1:?Provide the maintenance image by digest}"
export CLI="$root/apps/cli/src/Main.ts"
cli() { node --conditions=workspace-source "$CLI" "$@"; }
tar -czf "$work/installer.tgz" infrastructure/portable
node --conditions=workspace-source --input-type=module - "$work" <<'JS' &
import { encodeRelease } from "./apps/host/src/Manifest.ts"
import { generateKeyPairSync, createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"

const root=process.argv[2]+"/"
const {privateKey,publicKey}=generateKeyPairSync("ed25519")
const installer=readFileSync(root+"installer.tgz")
const hash=createHash("sha256").update(installer).digest("hex")
const server=createServer((req,res)=>res.end(installer))
server.listen(0,"127.0.0.1",()=>{
  const images=Object.fromEntries(["server","web","agent","collector"].map(role=>[role,"localhost/"+role+"@sha256:"+hash]))
  images.maintenance=process.env.MAINTENANCE_IMAGE
  for(const [role,repository] of [["caddy","caddy"],["cloudflared","cloudflare/cloudflared"],["valkey","valkey/valkey"]])images[role]=repository+"@sha256:"+hash
  const release={format:1,issued:Date.now(),version:"1.0.0",channel:"stable",revision:hash.slice(0,40),migrations:["20261216000000_test:"+hash],images,
    installer:{url:"http://127.0.0.1:"+server.address().port+"/archive",sha256:hash}}
  const signed=encodeRelease(release,privateKey.export({type:"pkcs8",format:"pem"}).toString())
  writeFileSync(root+"key.pem",publicKey.export({type:"spki",format:"pem"}))
  writeFileSync(root+"manifest",signed)
})
JS
listener=$!
project=
source_project=
cleanup() {
  kill "$listener" 2>/dev/null || true
  wait "$listener" 2>/dev/null || true
  for name in "$project" "$source_project"; do
    [ -n "$name" ] || continue
    label="label=com.docker.compose.project=$name"
    docker ps -aq --filter "$label" | while read -r id; do docker rm -f -v "$id"; done
    # Recovery mounts the files volume by name, so it carries no Compose label.
    docker volume ls -q | grep -E "^${name}([_-]|$)" | while read -r id; do docker volume rm "$id"; done
    docker network ls -q --filter "$label" | while read -r id; do docker network rm "$id"; done
  done
  rm -rf "$work"
}
trap cleanup EXIT
cd "$work"
for _ in $(seq 1 15); do [ ! -f manifest ] || break; sleep 1; done
test -s manifest
mkdir source target archive occupied-host
cd source
cli init --domain example.test --non-interactive --key ../key.pem --feed https://example.test/feeds --channel stable
project=$(jq -er .project state/installation.json)
source_project="$project"
jq --rawfile env .env '.values=($env|split("\n")|map(select(length>0)|split("=")|{key:.[0],value:.[1]})|from_entries)' state/installation.json >state/new.json
mv state/new.json state/installation.json
touch state/scheduled-update.json
jq -n --rawfile signed ../manifest --arg volume "$project-0000000000000000" '{current:{signed:$signed,volume:$volume},previous:null}' >state.json
export PG_VOLUME="$source_project" EDGE_PORT=8080 DOMAIN=example.test SERVER_ENV="$PWD/.env" BACKUP_ENV="$PWD/.env" EDGE_ENV="$PWD/.env"
export AGENT_IMAGE="$MAINTENANCE_IMAGE" SERVER_IMAGE="$MAINTENANCE_IMAGE" WEB_IMAGE="$MAINTENANCE_IMAGE"
compose() { docker compose --project-directory "$PWD" -p "$source_project" -f "$root/infrastructure/portable/compose.yaml" "$@"; }
compose up -d --wait postgres
compose run --rm -T provision
for migration in "$root"/apps/server/drizzle/*/migration.sql; do
  compose exec -T postgres psql -Xwq -U postgres -d workspace -v ON_ERROR_STOP=1 <"$migration"
done
compose exec -T postgres psql -Xw -U postgres -d workspace -v ON_ERROR_STOP=1 -c "CREATE TABLE core.rehearsal AS SELECT 'sentinel' AS slug"
compose exec -T postgres psql -Xw -U postgres -d engine -v ON_ERROR_STOP=1 -c 'CREATE TABLE engine.rehearsal(id int)'
compose exec -T postgres psql -Xwq -U postgres -d workspace -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO core.installations(id,slug,origin,publisher,digest,release,revision,status,grants)
VALUES ('00000000-0000-4000-8000-000000000019','journal','https://journal.example.test',
  repeat('a',64),repeat('b',64),'{"schema":{"min":1,"max":1}}',1,'active','[]');
CREATE DATABASE app_00000000000040008000000000000019;
CREATE ROLE app_00000000000040008000000000000019 LOGIN;
CREATE ROLE app_00000000000040008000000000000019_m LOGIN;
REVOKE ALL ON DATABASE app_00000000000040008000000000000019 FROM PUBLIC;
GRANT CONNECT ON DATABASE app_00000000000040008000000000000019 TO app_00000000000040008000000000000019,app_00000000000040008000000000000019_m;
\connect app_00000000000040008000000000000019
CREATE TABLE journal AS SELECT 'day one' AS content;
CREATE TABLE app_migrations(id int);
GRANT SELECT ON journal, app_migrations TO app_00000000000040008000000000000019;
SQL
if [ "${2:-}" = objects ]; then
  . "$root/scripts/test/RecoveryObjects.sh"
  exit 0
fi
compose run --rm --no-deps -T --entrypoint sh -v "${source_project}_files:/files" provision -ec '
  mkdir -p /files/objects/products/journal
  printf "day one" >/files/objects/products/journal/first.txt
  printf "text/plain" >/files/mime-$(printf products/journal/first.txt | sha256sum | cut -d" " -f1)
  chown -R 1000:1000 /files
  chmod -R u=rwX,g=rX,o= /files
'
docker run --rm --network none --entrypoint age-keygen "$MAINTENANCE_IMAGE" >../identity 2>../recipient
recipient=$(sed -n 's/^Public key: //p' ../recipient)
cli archive export journal --identity ../identity --recipient "$recipient"
set -- backups/journal-*.age
cli archive verify journal --identity ../identity --recipient "$recipient" --file "$1"
docker run --rm --network none --entrypoint age-keygen "$MAINTENANCE_IMAGE" >../wrong 2>/dev/null
if cli archive verify journal --identity ../wrong --recipient "$recipient" --file "$1" >../refusal 2>&1; then exit 1; fi
grep -q 'Recipient mismatch' ../refusal
if compose run --rm --no-deps -T -e BACKUP_RESERVE_MB=1000000000 backup backup now >../refusal 2>&1; then exit 1; fi
grep -q 'Insufficient free space' ../refusal
if compose run --rm --no-deps -T -e BACKUP_MAX_MB=1 backup backup now >../refusal 2>&1; then exit 1; fi
grep -q 'budget exceeded' ../refusal
compose run --rm --no-deps -T backup backup now
compose run --rm --no-deps -T backup backup drill
cp state/managed/evidence/generation ../generation
echo stale >state/managed/evidence/generation
if compose run --rm --no-deps -T backup backup drill >../refusal 2>&1; then exit 1; fi
grep -q 'Stale kit' ../refusal
cat ../generation >state/managed/evidence/generation
export SNAPSHOT
SNAPSHOT=$(compose run --rm --no-deps -T backup backup list | jq -er '.[0]|select(.tags|index("objects"))|.id')
test "${#SNAPSHOT}" -eq 64
openssl rand -hex 32 >../invalid-key
chmod 444 ../invalid-key
if compose run --rm --no-deps -T -v "$work/invalid-key:/keys/backup/backup_password:ro" backup backup drill >../refusal 2>&1; then exit 1; fi
grep -qi 'wrong password' ../refusal
compose run --rm --no-deps -T -v "$work/archive:/output" --entrypoint sh provision -ec 'cp -R /archive/repository /output/'
# Corrupt the disposable source only after its independent off-host copy is safe.
compose run --rm --no-deps -T --entrypoint sh backup -ec '
  file=$(find /archive/repository/data -type f -print -quit)
  test -n "$file"
  chmod u+w "$file"
  printf damaged >"$file"
'
if compose run --rm --no-deps -T backup backup check >../refusal 2>&1; then exit 1; fi
compose run --rm --no-deps -T --entrypoint sh backup -ec 'jq -e ".ok==false and .reason==\"repository\"" /reports/check.json'
compose down -v
cd ../target
if cli recover --kit missing --snapshot "$SNAPSHOT" >../refusal 2>&1; then exit 1; fi
grep -q 'fenced' ../refusal
touch occupied
if cli recover --kit ../key.pem --manifest ../manifest --key ../key.pem --snapshot "$SNAPSHOT" --fenced >../refusal 2>&1; then exit 1; fi
grep -q 'empty directory' ../refusal
rm occupied
echo '{}' >../tampered
if cli recover --fenced --kit ../key.pem --snapshot "$SNAPSHOT" --manifest ../tampered --key ../key.pem >../refusal 2>&1; then exit 1; fi
grep -q 'Invalid recovery release signature' ../refusal
expect <<'TCL'
set timeout 120
set pass [exec openssl rand -hex 24]
cd ../source
spawn node --conditions=workspace-source $env(CLI) kit
expect {
  -re "Enter passphrase.*:" {send "$pass\r"}
  timeout {exit 3}
  eof {exit 4}
}
expect -re "Confirm passphrase.*:"
send "$pass\r"
expect eof
if {[lindex [wait] 3] != 0} {exit 5}
cd ../target
set kit [lindex [glob ../source/backups/recovery*.age] 0]
# A failed recovery must leave nothing that blocks its own retry on the same host.
spawn node --conditions=workspace-source $env(CLI) recover --kit $kit --manifest ../manifest --key ../key.pem --snapshot [string repeat 0 64] --archive ../archive --fenced
expect {
  -re "Enter passphrase.*:" {send "$pass\r"}
  timeout {exit 14}
  eof {exit 15}
}
expect eof
if {[lindex [wait] 3] == 0} {exit 16}
spawn node --conditions=workspace-source $env(CLI) recover --kit $kit --manifest ../manifest --key ../key.pem --snapshot $env(SNAPSHOT) --archive ../archive --fenced
expect {
  -re "Enter passphrase.*:" {send "$pass\r"}
  timeout {exit 6}
  eof {exit 7}
}
expect eof
if {[lindex [wait] 3] != 0} {exit 8}
cd ../occupied-host
spawn node --conditions=workspace-source $env(CLI) recover --kit $kit --manifest ../manifest --key ../key.pem --snapshot $env(SNAPSHOT) --archive ../archive --fenced
expect {
  -re "Enter passphrase.*:" {send "$pass\r"}
  timeout {exit 9}
  eof {exit 10}
}
expect {
  "already has resources" {expect eof}
  timeout {exit 11}
  eof {exit 12}
}
if {[lindex [wait] 3] == 0} {exit 13}
TCL
test "$(cat state/managed/recovered)" = "$SNAPSHOT"
test ! -e state/scheduled-update.json
test -z "$(docker ps -aq --filter "label=com.docker.compose.project=$project")"
export PG_VOLUME
PG_VOLUME=$(jq -er .current.volume state.json)
test "$PG_VOLUME" != "$project-0000000000000000"
source_project=$project
compose up -d --wait postgres
test "$(compose exec -T postgres psql -XwAt -U postgres -d workspace -c 'SELECT slug FROM core.rehearsal')" = sentinel
compose run --rm --no-deps -T --entrypoint sh --user 1000:1000 backup -ec '
  test "$(cat /files/objects/products/journal/first.txt)" = "day one"
  test "$(cat /files/mime-$(printf products/journal/first.txt | sha256sum | cut -d" " -f1))" = text/plain
'
compose down -v
echo "Encrypted kit, files and cluster recovery passed."
