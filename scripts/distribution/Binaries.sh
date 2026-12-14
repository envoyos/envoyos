#!/bin/sh
# Build outside the signing step. Only the trusted public key enters the CLI.
set -eu
export VERSION="${1:?version required}"
output="${2:?output directory required}"
mkdir -p "$output"
node scripts/distribution/Bundle.ts --release
work=$(mktemp -d "$output/build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT

for os in linux darwin; do
  for cpu in amd64 arm64; do
    arch=$cpu
    if [ "$cpu" = amd64 ]; then arch=x64-baseline; fi
    bun build scripts/dist/envoyos-release.mjs --compile --target="bun-$os-$arch" \
      --no-compile-autoload-dotenv --no-compile-autoload-bunfig --outfile "$work/envoyos"
    if [ "$os-$cpu" = linux-amd64 ] && [ "$(uname -sm)" = "Linux x86_64" ]; then
      [ "$("$work/envoyos" --version)" = "envoyos v$VERSION" ]
      "$work/envoyos" config example > /dev/null
    fi
    cp LICENSE "$work/LICENSE"
    COPYFILE_DISABLE=1 tar -czf "$output/envoyos-$os-$cpu.tar.gz" -C "$work" envoyos LICENSE
    rm "$work/envoyos"
  done
done
