#!/usr/bin/env bash
# Seed only a disposable perf stack. The image supplies Node and the matching installed runtime.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
bash scripts/perf/local.sh
: "${PERF_TIDE_IMAGE:?Set the local app image built with this runtime}"
test -f "$dir/session.json"
chmod 644 "$dir/tls.crt"
id=$(uuidgen | tr '[:upper:]' '[:lower:]')
credential=$(openssl rand -hex 24)
hash=$(printf %s "$credential" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')
release=$(jq -cr '.descriptor|fromjson|.version="1.0.0"|del(.manifest.icon)|.manifest.id="timers"|.manifest.name="Timers"|.manifest.version="1.0.0"|.manifest.capabilities={required:["jobs.run"],optional:[]}|.manifest.jobs=[.manifest.jobs[0]|.timeout=120000| .attempts=1| .name="sample.setup"|.capabilities=["jobs.run"],(.name="sample.reminder"|.capabilities=[]),(.name="sample.cleanup"|.capabilities=[]|.retrySafe=true)]|@base64' scripts/catalog/tide.json)
docker exec -i "$project-postgres-1" psql -Xq -U postgres -d workspace -v ON_ERROR_STOP=1 <<SQL
INSERT INTO core.installations(id,slug,origin,publisher,digest,release,credential,revision,status,grants,healthy)
SELECT '$id','timers','https://timers.example.test','sample',r->>'manifestDigest',r,'$hash',1,'active',r->'manifest'->'capabilities'->'required',true
FROM (SELECT convert_from(decode('$release','base64'),'UTF8')::jsonb r) descriptor;
with t as (select (1000*extract(epoch from clock_timestamp()))::bigint ms)
insert into workflows.runs(app,job,principal,key,digest,input,status,installation_revision,created,updated,due,deadline)
select '$id','sample.setup',o.id::text,'setup','fixture','{"trigger":"manual"}','waiting_capacity',1,ms,ms,ms,ms+240000
from core.owner o cross join t;
SQL
docker run -d --label "envoyos.perf=$project" --name "$project-timers" --network "${project}_private" -v "$dir/tls.crt:/tls.crt:ro" -e NODE_EXTRA_CA_CERTS=/tls.crt -e ENVOYOS_INSTALLATION="$id" -e ENVOYOS_CREDENTIAL="$credential" -e ENVOYOS_ISSUER=https://api.example.test -e ENVOYOS_ORIGIN=https://timers.example.test -v "$PWD/scripts/perf/timers.mjs:/app/server/timers.mjs:ro" "$PERF_TIDE_IMAGE" node server/timers.mjs
