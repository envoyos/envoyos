#!/usr/bin/env bash
# Build from the workspace, then pack from a staging directory without workspace-only conditions.
set -euo pipefail
mkdir -p "${1:?Usage: Pack.sh OUTPUT_DIRECTORY}" research/scratchpad
output=$(cd "$1" && pwd)
stage=$(mktemp -d "$PWD/research/scratchpad/pack.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
version=$(jq -er .version apps/cli/package.json)

# Stale modules survive incremental builds. UI already cleans and copies its assets on prepack.
rm -rf packages/{sdk,runtime,testing,react,preview}/dist
pnpm exec tsc -b --force packages/runtime packages/testing packages/react packages/preview
for id in sdk runtime testing react ui preview; do
  pnpm -C "packages/$id" pack --out "$stage/candidate.tgz" --silent
  tar -xzf "$stage/candidate.tgz" -C "$stage"
  cp LICENSE "$stage/package/"
  (
    cd "$stage/package"
    jq -e --arg name "@envoyos/$id" --arg version "$version" '
      select(.name == $name and .version == $version and .private == false) |
      del(.devDependencies, .scripts, .files, .exports[]["workspace-source"])
    ' package.json > publish.json
    mv publish.json package.json
    npm pack --silent --ignore-scripts --pack-destination "$output"
  )
  rm -rf "$stage/package"
done
