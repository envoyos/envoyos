#!/usr/bin/env bash
# Crash only the disposable app containers. Never target an existing installation.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
bash scripts/perf/local.sh
: "${PERF_TIDE_IMAGE:?Set a local image with the matching runtime}"
test -f "$dir/session.json"
chmod 644 "$dir/tls.crt"
sql() {
  docker exec -i "$project-postgres-1" psql -XAtq -U postgres -d "$1" -v ON_ERROR_STOP=1
}
id=$(uuidgen | tr '[:upper:]' '[:lower:]')
credential=$(openssl rand -hex 24)
hash=$(printf %s "$credential" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')
release=$(jq -cnr '{
  version:"1.0.0",apiMajor:1,image:"fixture",manifestDigest:"fixture",features:["postgres"],schema:{min:1,max:2},
  manifest:{
    format:1,id:"receipts",name:"Receipts",description:"Workflow drill",version:"1.0.0",
    capabilities:{required:["jobs.run"],optional:[]},
    jobs:[{name:"sample.rebuild",version:1,timeout:3600000,concurrency:1,attempts:3,outbox:true,
      input:{type:"object"},output:{type:"object"}}]
  }
}|@base64')
owner=$(sql workspace <<< 'SELECT id FROM core.owner')
db=app_${id//-/}
password=$(openssl rand -hex 24)
migration=$(openssl rand -hex 24)
sql workspace <<SQL
INSERT INTO core.installations(id,slug,origin,publisher,digest,release,credential,revision,status,grants,healthy)
SELECT '$id','receipts','https://receipts.example.test','sample',r->>'manifestDigest',r,'$hash',1,'active',r->'manifest'->'capabilities'->'required',true
FROM (SELECT convert_from(decode('$release','base64'),'UTF8')::jsonb r) descriptor;
CREATE DATABASE $db;
CREATE ROLE ${db}_m LOGIN CONNECTION LIMIT 2 PASSWORD '$migration';
CREATE ROLE $db LOGIN CONNECTION LIMIT 5 PASSWORD '$password';
REVOKE ALL ON DATABASE $db FROM PUBLIC;
GRANT CONNECT ON DATABASE $db TO $db, ${db}_m;
SQL
sql "$db" <<SQL
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO $db;
GRANT CREATE,USAGE ON SCHEMA public TO ${db}_m;
ALTER DEFAULT PRIVILEGES FOR ROLE ${db}_m IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO $db;
SQL
args=(--init --label "envoyos.perf=$project" --network "${project}_private" -v "$PWD/scripts/perf/receipts.mjs:/app/server/receipts.mjs:ro")
docker run --rm "${args[@]}" -e DRILL=migrate -e DATABASE_URL="postgresql://${db}_m:$migration@postgres/$db" "$PERF_TIDE_IMAGE" node server/receipts.mjs
sql "$db" <<< "REVOKE INSERT,UPDATE,DELETE ON app_migrations FROM $db;"
args+=(-v "$dir/tls.crt:/tls.crt:ro" -e NODE_EXTRA_CA_CERTS=/tls.crt -e ENVOYOS_INSTALLATION="$id"
  -e ENVOYOS_CREDENTIAL="$credential" -e ENVOYOS_ISSUER=https://api.example.test -e ENVOYOS_ORIGIN=https://receipts.example.test
  -e DATABASE_URL="postgresql://$db:$password@postgres/$db" -e DRILL_OWNER="$owner")
for mode in commit unacknowledged; do
  code=0
  docker run --rm "${args[@]}" -e DRILL="$mode" "$PERF_TIDE_IMAGE" node server/receipts.mjs || code=$?
  echo "$mode exit $code"
  [[ $code == 137 ]] || exit 1
done
test "$(sql "$db" <<< 'SELECT count(*) FROM documents')" = 1
test "$(sql workspace <<< "SELECT count(*) FROM workflows.runs WHERE app='$id'")" = 1
docker run -d --name "$project-receipts" --restart on-failure:2 "${args[@]}" -e DRILL=work "$PERF_TIDE_IMAGE" node server/receipts.mjs
