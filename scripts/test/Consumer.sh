#!/usr/bin/env bash
set -euo pipefail
node --conditions=workspace-source scripts/distribution/Bundle.ts
mkdir -p research/scratchpad
stage=$(mktemp -d "$PWD/research/scratchpad/consumer.XXXXXXXX")
name="consumer-${stage##*.}"
root=$PWD
cleanup() {
  if test "${1:-}" != "--registry"; then
    docker rm -f "$name-pg" "$name-app" >/dev/null 2>&1 || true
    docker network rm "$name" >/dev/null 2>&1 || true
  fi
  rm -rf "$stage"
}
trap 'cleanup "${1:-}"' EXIT
case "${1:-}" in
  ""|--registry) archives="$stage"; bash scripts/distribution/Pack.sh "$archives" ;;
  --input) archives=${2:?Missing input directory} ;;
  --output) archives=${2:?Missing output directory}; bash scripts/distribution/Pack.sh "$archives" ;;
  *) echo "Usage: Consumer.sh [--registry | --input DIR | --output DIR]" >&2; exit 2 ;;
esac
version=$(jq -er .version apps/cli/package.json)
mkdir "$stage/input"
for id in sdk runtime testing react ui preview; do
  cp "$archives/envoyos-$id-$version.tgz" "$stage/input/$id.tgz"
  tar -xzf "$stage/input/$id.tgz" -C "$stage"
  (cd "$stage/package" && node "$root/scripts/test/consumer/Pack.mjs" "$id" "$version")
  cp "$stage/package/package.json" "$stage/input/$id.json"
  rm -rf "$stage/package"
done
cp scripts/dist/envoyos.mjs scripts/test/consumer/{Registry.mjs,Exports.mjs,Install.sh,Smoke.mjs,Installed.mjs,Artifacts.mjs,Boundary.txt} "$stage/input/"
if test "${1:-}" = "--registry"; then
  (cd "$stage/input" && node Registry.mjs)
  exit
fi
docker network create "$name" >/dev/null
password=$(openssl rand -hex 24)
docker run -d --rm --name "$name-pg" --network "$name" --network-alias pg \
  -e POSTGRES_PASSWORD="$password" pgvector/pgvector:1.0.0-pg19-trixie@sha256:982950097fbc56a7e66f3e2a064d767c7421bd58cf879d9ea1e4be403e2bb837 >/dev/null
docker exec "$name-pg" sh -ec '
  for i in $(seq 1 40); do
    if pg_isready -h 127.0.0.1 -U postgres; then exec createdb -U postgres background; fi
    sleep 1
  done
  exit 1'
docker create --name "$name-app" --network "$name" -w /consumer \
  -e DATABASE_URL="postgresql://postgres:$password@pg:5432/postgres" \
  node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f bash Install.sh >/dev/null
docker cp "$stage/input/." "$name-app:/consumer"
docker start -a "$name-app"
