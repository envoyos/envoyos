#!/usr/bin/env bash
set -euo pipefail
pnpm exec tsc -b packages/runtime packages/testing packages/react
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
mkdir "$stage/input"
libraries=(sdk runtime testing react ui glass-ui)
printf '%s\n' "${libraries[@]}" >"$stage/input/libraries.txt"
for id in "${libraries[@]}"; do
  (cd "packages/$id" && pnpm pack --pack-destination "$stage" > /dev/null)
  tar -xzf "$stage"/envoyos-"$id"-*.tgz -C "$stage"
  (cd "$stage/package" && node "$root/scripts/test/consumer/Pack.mjs")
  cp "$stage/package/package.json" "$stage/input/$id.json"
  (cd "$stage/package" && npm pack --silent --ignore-scripts --pack-destination "$stage/input" >/dev/null)
  mv "$stage/input"/envoyos-"$id"-*.tgz "$stage/input/$id.tgz"
  rm -rf "$stage/package"
done
cp scripts/dist/envoyos.mjs scripts/test/consumer/{Registry.mjs,Exports.mjs,Install.sh,Smoke.mjs,Boundary.txt} "$stage/input/"
if test "${1:-}" = "--registry"; then
  (cd "$stage/input" && node Registry.mjs)
  exit
fi
docker network create "$name" >/dev/null
password=$(openssl rand -hex 24)
docker run -d --rm --name "$name-pg" --network "$name" --network-alias pg \
  -e POSTGRES_PASSWORD="$password" pgvector/pgvector:1.0.0-pg19-trixie >/dev/null
docker create --name "$name-app" --network "$name" -w /consumer \
  -e DATABASE_URL="postgresql://postgres:$password@pg:5432/postgres" \
  node:26.15.0-bookworm-slim bash Install.sh >/dev/null
docker cp "$stage/input/." "$name-app:/consumer"
docker start -a "$name-app"
