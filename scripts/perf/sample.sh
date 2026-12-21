#!/usr/bin/env bash
# Sample a dedicated Compose project from a separate sampler container. Read counters, never query text or payloads.
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
[[ $1 =~ ^[a-z0-9-]+$ && $2 =~ ^[1-9][0-9]{0,4}$ ]] || exit 2
test -f "$dir/env"
# Each sample gets a new directory. mkdir without -p refuses an existing one.
mkdir -p "$dir/samples"
out="$dir/samples/$(date -u +%Y%m%dT%H%M%SZ)-$(git rev-parse --short=8 HEAD)-$1"
mkdir "$out"
sampler="$project-sampler"
targets=()
while read -r name id; do
  name=${name#/}
  [[ $name == "$sampler" ]] && continue
  targets+=("$name=$id")
  docker inspect --format '{{.Name}} {{.Image}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' "$id" >> "$out/images.txt"
done < <({
  docker ps --filter "label=com.docker.compose.project=$project" --format '{{.Names}} {{.ID}}'
  docker ps --filter "label=envoyos.perf=$project" --format '{{.Names}} {{.ID}}'
} | sort -u | while read -r name _; do docker inspect --format '{{.Name}} {{.Id}}' "$name"; done)
chmod 777 "$out"
compose --profile sampler run -d --rm --no-deps --name "$sampler" -v "$out:/out" sampler > /dev/null
trap 'docker rm -fv "$sampler" > /dev/null 2>&1 || true; kill "${listener:-}" 2> /dev/null || true' EXIT
core=$(docker inspect --format '{{.Id}}' "$project-server-1")
usage() { docker exec "$sampler" sh /Sampler.sh usage "$core"; }

# Calibrate one Core healthcheck: 20 probes, minus Core's own CPU over an equally long quiet interval.
millis() { node -p "Date.now()"; }
before=$(millis)
first=$(usage)
for _ in $(seq 20); do docker exec "$project-server-1" node apps/server/bundle/Healthcheck.js; done
probed=$(usage)
sleep "$(awk -v ms="$(($(millis) - before))" 'BEGIN {printf "%.3f", ms / 1000}')"
quiet=$(usage)
echo "$first $probed $quiet 20" > "$out/calibration.txt"

start=$(date +%s)
docker events --since "$start" --until "$((start + $2))" --filter event=exec_start --format '{{.Actor.Attributes.name}} {{.Action}}' |
  awk -v prefix="$project-" 'index($1,prefix)==1 && /Healthcheck.js|pg_isready|fetch\(/ {n[$1]++} END{for(i in n)print i,n[i]}' > "$out/probes.txt" &
listener=$!
docker exec "$sampler" sh /Sampler.sh watch "$2" "${targets[@]}"
wait "$listener"
docker rm -fv "$sampler" > /dev/null
chmod 700 "$out"
node scripts/perf/report.ts "$out"
echo "$out"
