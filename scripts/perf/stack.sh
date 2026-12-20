#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
mkdir -p "$dir"
case "$1" in
 setup)
  [[ ${2:-1} =~ ^(0|1|10)$ ]] || exit 2
  [[ ${PERF_PORT:-43115} =~ ^[0-9]{4,5}$ ]] || exit 2
  [[ ${PERF_TIMING:-0} =~ ^[01]$ && ${PERF_OUTAGE:-0} =~ ^[01]$ ]] || exit 2
  telemetry=local
  endpoint=""
  if [[ ${PERF_OUTAGE:-0} == 1 ]]; then
    telemetry=grafana
    endpoint=http://127.0.0.1:1
  fi
  timing=""
  if [[ ${PERF_TIMING:-0} == 1 ]]; then timing=--import=/timing.mjs; fi
  test ! -e "$dir/env" || { echo "Run exists. Use another PERF_PROJECT or clean this one."; exit 1; }
  test -z "$(docker ps -aq --filter "label=envoyos.perf=$project")"
  test -z "$(docker ps -aq --filter "label=com.docker.compose.project=$project")"
  test -z "$(docker volume ls -q --filter "label=com.docker.compose.project=$project")"
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=*.example.test' -addext 'subjectAltName=DNS:*.example.test' -keyout "$dir/tls.key" -out "$dir/tls.crt" 2>/dev/null
  cat > "$dir/env" <<CONFIG
WEB_IMAGE=${PERF_WEB:-envoyos-perf-web}
SERVER_IMAGE=${PERF_SERVER:-envoyos-perf-server}
MAINTENANCE_IMAGE=${PERF_MAINTENANCE:-envoyos-perf-maintenance}
AGENT_IMAGE=unused
OS_HOME_SUBDOMAIN=home
OS_DOMAIN=example.test
# The fixture enrolls a synthetic owner in the browser, without a private setup proof.
OWNER_SETUP_MODE=browser
SAMPLE_SECRET=$(openssl rand -hex 24)
SAMPLER_PASSWORD=$(openssl rand -hex 24)
BENCH_PORT=${PERF_PORT:-43115}
TELEMETRY_PROVIDER=$telemetry
TELEMETRY_ENDPOINT=$endpoint
BENCH_NODE=$timing
CONFIG
  trap 'echo "Fixture incomplete. Clean $project with bash scripts/perf/stack.sh clean" >&2' ERR
  compose up -d --wait edge gateway seaweedfs
  compose exec -T postgres psql -U postgres -d workspace -v ON_ERROR_STOP=1 -c "CREATE EXTENSION pg_stat_statements"
  # pg_read_all_stats lets the sampler count statements of every role. It selects counters, never query text.
  sed -n 's/^SAMPLER_PASSWORD=//p' "$dir/env" | compose exec -T postgres sh -ec 'read -r password; psql -XAtq -U postgres -d workspace -v ON_ERROR_STOP=1 -v password="$password" <<SQL
CREATE ROLE perf_sampler LOGIN PASSWORD :'"'"'password'"'"' IN ROLE pg_read_all_stats;
GRANT CONNECT ON DATABASE workspace TO perf_sampler;
GRANT USAGE ON SCHEMA public TO perf_sampler;
SQL'
  node apps/e2e/perf/enroll.ts
  if [[ ${2:-1} != 0 ]]; then bash scripts/perf/apps.sh "${2:-1}"; fi
  echo "Fixture ready. Data directory: $dir"
  ;;
 clean)
  test -f "$dir/env"
  docker ps -aq --filter "label=envoyos.perf=$project" | while read -r id; do docker rm -fv "$id"; done
  compose --profile sampler down -v --remove-orphans
  rm -f "$dir"/{env,tls.key,tls.crt,session.json,seed.json}
  ;;
 restart)
  test -f "$dir/env"
  compose restart server edge
  compose up --wait -d --no-deps --no-recreate server edge
  ;;
 *) exit 2 ;;
esac
