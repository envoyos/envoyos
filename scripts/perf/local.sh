#!/usr/bin/env bash
# All fixture commands must use the same local Docker context as Compose.
project=${PERF_PROJECT:?Set PERF_PROJECT to eosperf followed by digits}
[[ $project =~ ^eosperf[0-9]+$ ]] || exit 2
context=$(docker context show)
[[ $(docker context inspect "$context" --format '{{.Endpoints.docker.Host}}') == unix://* && -z ${DOCKER_HOST:-} ]] || {
  echo "Use a local Docker socket" >&2
  exit 2
}
dir=${PERF_DIR:-research/scratchpad/perf/$project}
[[ $dir == /* ]] || dir=$PWD/$dir
compose() {
  env -i DOCKER_CONTEXT="$context" PATH="$PATH" HOME="$HOME" BENCH_DIR="$dir" BENCH_ROOT="$PWD" docker compose --env-file "$dir/env" -p "$project" -f infrastructure/maintenance/compose.yaml -f scripts/perf/compose.yaml "$@"
}
if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  test -f "$dir/env"
  test "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$project-postgres-1")" = "$project"
fi
