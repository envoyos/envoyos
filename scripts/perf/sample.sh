#!/usr/bin/env bash
# Sample a dedicated Compose project. Read counters, never query text or payloads.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
[[ $1 =~ ^[a-z0-9-]+$ && $2 =~ ^[1-9][0-9]{0,4}$ ]] || exit 2
test -f "$dir/env"
# Each sample gets a new directory. mkdir without -p refuses an existing one.
mkdir -p "$dir/samples"
out="$dir/samples/$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short=8 HEAD)-$1"
mkdir "$out"
containers=$(docker ps --filter "label=com.docker.compose.project=$project" --format '{{.Names}}'
docker ps --filter "label=envoyos.perf=$project" --format '{{.Names}}')
for container in $containers; do
  docker inspect --format '{{.Name}} {{.Image}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' "$container" >> "$out/images.txt"
done
start=$(date +%s)
docker events --since "$start" --until "$((start + $2))" --filter event=exec_start --format '{{.Actor.Attributes.name}} {{.Action}}' |
  awk -v prefix="$project-" 'index($1,prefix)==1 && /Healthcheck.js|pg_isready|fetch\(/ {n[$1]++} END{for(i in n)print i,n[i]}' > "$out/probes.txt" &
listener=$!
trap 'kill "$listener" 2>/dev/null || true' EXIT
sample() {
  local stamp
  stamp=$(date +%s)
  for container in $containers; do
    docker exec "$container" sh -c '
      awk "/^usage_usec /{print \$2}" /sys/fs/cgroup/cpu.stat
      awk "/^anon /{print \$2}" /sys/fs/cgroup/memory.stat
      awk "/^VmRSS:/{print \$2}" /proc/1/status
      awk "{print \$3}" /proc/1/schedstat
      awk "{for(i=2;i<=NF;i++){split(\$i,a,\"=\");s[a[1]]+=a[2]}} END{print s[\"rbytes\"]+0,s[\"wbytes\"]+0}" /sys/fs/cgroup/io.stat
    ' | xargs echo "$stamp" "$container" >> "$out/process.txt"
  done
  docker exec "$project-postgres-1" psql -U postgres -d workspace -XAt -v ON_ERROR_STOP=1 -c "
    SELECT $stamp,case when d.datname like 'app_%' then 'app' else d.datname end,coalesce(sum(s.calls),0),coalesce(round(sum(s.total_exec_time)::numeric,2),0),
      (select count(*) from pg_stat_activity where datid=d.oid and pid<>pg_backend_pid()),
      (select count(*) from pg_stat_activity where datid=d.oid and state='active' and pid<>pg_backend_pid())
    FROM pg_database d left join pg_stat_statements s on s.dbid=d.oid and s.userid<>(select oid from pg_roles where rolname='postgres')
    WHERE datname IN ('workspace','engine') OR datname LIKE 'app_%' GROUP BY d.oid,d.datname ORDER BY 2" >> "$out/sql.txt"
}
sample
while (( $(date +%s) < start + $2 ));do
  left=$((start + $2 - $(date +%s)))
  if (( left > 60 )); then left=60; fi
  if (( left > 0 )); then sleep "$left"; fi
  sample
done
wait "$listener"
trap - EXIT
node scripts/perf/report.ts "$out"
echo "$out"
