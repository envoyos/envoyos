#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
[[ $1 =~ ^(1|10)$ ]] || exit 2
test -f "$dir/session.json"
chmod 644 "$dir/tls.crt"
catalog=${PERF_CATALOG:-scripts/catalog/tide.json}
extension=$(jq -r '.descriptor|fromjson|.manifest.settings[]?|select(.key=="TIDE_EXTENSION_ORIGIN")|.extensionId' "$catalog")
[[ -z $extension || $extension =~ ^[a-p]{32}$ ]] || exit 2
image=$(jq -r '.descriptor|fromjson|.image' "$catalog")
image=${PERF_TIDE_IMAGE:-$image}
limit=${PERF_CONNECTIONS:-12}
capacity=${PERF_CAPACITY:-2}
[[ $capacity =~ ^([1-9]|[12][0-9]|3[0-2])$ ]] || exit 2
[[ $limit =~ ^([1-9]|[1-5][0-9]|6[0-4])$ ]] || exit 2
version=$(jq -r '.descriptor|fromjson|.version' "$catalog")
sql() {
  docker exec -i "$project-postgres-1" psql -Xq -U postgres -d "$1" -v ON_ERROR_STOP=1
}
for ((i=0;i<$1;i++));do
  slug=worker$i
  if (( i == 0 ));then slug=tide;fi
  id=$(uuidgen | tr '[:upper:]' '[:lower:]')
  credential=$(openssl rand -hex 24)
  hash=$(printf %s "$credential" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')
  release=$(jq -cr --arg slug "$slug" '.descriptor|fromjson|if $slug=="tide" then . else
    .manifest={format:1,id:$slug,name:("Worker "+$slug),description:"Sample worker",version:.version,
      profile:"background",surfaces:["api","worker"],database:.manifest.database,
      capabilities:{required:["jobs.run"],optional:[]},
      jobs:[{name:"sample.task",version:1,timeout:60000,attempts:1,concurrency:1,capabilities:[],
        input:{type:"object"},output:{type:"object"}}]} end|@base64' "$catalog")
  sql workspace <<SQL
INSERT INTO core.installations(id,slug,origin,publisher,digest,release,credential,revision,status,grants,healthy)
SELECT '$id','$slug','https://$slug.example.test','sample',r->>'manifestDigest',r,'$hash',1,'active',r->'manifest'->'capabilities'->'required',true
FROM (SELECT convert_from(decode('$release','base64'),'UTF8')::jsonb r) descriptor;
SQL
  args=(--label "envoyos.perf=$project" --name "$project-$slug" --network "${project}_private" --network-alias "$slug" --cpus=1 --memory=512m -v "$dir/tls.crt:/tls.crt:ro" -e NODE_EXTRA_CA_CERTS=/tls.crt -e ENVOYOS_INSTALLATION="$id" -e ENVOYOS_CREDENTIAL="$credential" -e ENVOYOS_ISSUER=https://api.example.test -e ENVOYOS_ORIGIN="https://$slug.example.test")
  if (( i > 0 ));then
    docker run -d "${args[@]}" -e SAMPLE_CAPACITY="$capacity" -e SAMPLE_ID="$slug" -e SAMPLE_VERSION="$version" -v "$PWD/scripts/perf/worker.mjs:/app/server/worker.mjs:ro" "$image" node server/worker.mjs
    continue
  fi
  if [[ -n $extension ]]; then args+=(-e "TIDE_EXTENSION_ORIGIN=chrome-extension://$extension"); fi
  args+=(-e "TIDE_AUDIT_IP_SALT=$(openssl rand -hex 32)")
  db=app_${id//-/}
  migration=$(openssl rand -hex 24)
  password=$(openssl rand -hex 24)
  sql workspace <<SQL
CREATE DATABASE $db;
CREATE ROLE ${db}_m LOGIN CONNECTION LIMIT 2 PASSWORD '$migration';
CREATE ROLE $db LOGIN CONNECTION LIMIT $limit PASSWORD '$password';
REVOKE ALL ON DATABASE $db FROM PUBLIC;
GRANT CONNECT ON DATABASE $db TO $db, ${db}_m;
SQL
  sql "$db" <<SQL
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO $db;
GRANT CREATE,USAGE ON SCHEMA public TO ${db}_m;
ALTER DEFAULT PRIVILEGES FOR ROLE ${db}_m REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE ${db}_m IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO $db;
ALTER DEFAULT PRIVILEGES FOR ROLE ${db}_m IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO $db;
SQL
  docker run --rm --network "${project}_private" -e DATABASE_URL="postgresql://${db}_m:$migration@postgres/$db" "$image" node dist/server/Migrate.js
  sql "$db" <<< "REVOKE INSERT,UPDATE,DELETE ON app_migrations FROM $db;"
  docker run -d "${args[@]}" -v "$PWD/scripts/perf/ready.mjs:/ready.mjs:ro" -v "$PWD/scripts/perf/timing.mjs:/timing.mjs:ro" -e NODE_OPTIONS="$(sed -n 's/^BENCH_NODE=//p' "$dir/env")" -e ENVOYOS_PROBE_FILE=true -e DATABASE_POOL_MAX="$limit" -e DATABASE_URL="postgresql://$db:$password@postgres/$db" "$image"
  docker exec "$project-tide" node /ready.mjs
done
