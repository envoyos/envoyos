#!/usr/bin/env bash
# Exercise the publisher with no network, credentials or registry writes.
set -euo pipefail
root=$PWD
mkdir -p research/scratchpad
work=$(mktemp -d "$root/research/scratchpad/npm.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir artifacts apps apps/cli
export RELEASE_DIR=artifacts PATH="$work:$PATH" GITHUB_REPOSITORY=envoyos/envoyos GITHUB_REF=refs/heads/main
export GITHUB_ACTIONS=true ACTIONS_ID_TOKEN_REQUEST_URL=fixture
version=0.1.0-beta.0
echo beta > artifacts/channel
echo "{\"version\":\"$version\"}" >release.json
cp release.json apps/cli/package.json
mkdir package
for id in sdk runtime testing react ui; do
  jq --arg v "$version" '.version=$v' "$root/packages/$id/package.json" >package/package.json
  tar -czf "artifacts/envoyos-$id-$version.tgz" package
done
cat >npm <<'NPM'
#!/usr/bin/env bash
set -eu
echo "$@" >>calls
if [[ $1 == publish ]]; then
  touch "${2%.tgz}.sent"
fi
NPM
cat >curl <<'CURL'
#!/usr/bin/env bash
set -eu
while [[ $# -gt 0 ]]; do
  case $1 in
    -o) shift; out=$1 ;;
    https:*) url=$1 ;;
    -w) status=true ;;
  esac
  shift
done
case "$url" in
  */dist-tags) echo '{"beta":"0.1.0-beta.0"}' ;;
  *.tgz) cp "artifacts/envoyos-${url##*/}" "$out" ;;
  *)
    id=${url%/*}
    id=${id##*%2f}
    v=${url##*/}
    file=artifacts/envoyos-$id-$v
    if [[ ! -e $file.sent ]]; then echo 404; exit; fi
    hash=$(openssl dgst -sha512 -binary "$file.tgz" | openssl base64 -A)
    if [[ "$id" == "${bad:-}" ]]; then hash=invalid; fi
    echo "{\"name\":\"@envoyos/$id\",\"version\":\"$v\",\"dist\":{\"integrity\":\"sha512-$hash\",\"attestations\":{\"provenance\":{\"predicateType\":\"https://slsa.dev/provenance/v1\"}}}}" >"$out"
    if [[ -n ${status:-} ]]; then echo 200; fi ;;
esac
CURL
chmod +x curl npm
publisher="$root/scripts/distribution/Npm.sh"
bash "$publisher" prepare
touch "artifacts/envoyos-sdk-$version.sent"
bash "$publisher" stage
bash "$publisher" stage
test "$(grep -c '^publish .* --provenance --tag candidate' calls)" = 4
if bad=ui bash "$publisher" promote; then exit 1; fi
if grep -q dist-tag calls; then exit 1; fi
bash "$publisher" promote
test "$(grep -c '^dist-tag add .* beta ' calls)" = 5
printf x >>artifacts/npm-integrity.txt
if bash "$publisher" promote; then exit 1; fi

# Exercise both bootstrap paths under the system Bash, including macOS Bash 3.2.
cat >npm <<'NPM'
#!/usr/bin/env bash
set -eu
if [[ $1 == whoami ]]; then exit 0; fi
jq -e '.version == "0.0.0" and .exports == {}' package.json >/dev/null
echo "$@" >>"$RELEASE_DIR/bootstrap-calls"
NPM
printf '%s\n' '#!/bin/sh' 'echo 404' >curl
export RELEASE_DIR="$work/artifacts"
cd "$root"
/bin/bash scripts/distribution/Bootstrap.sh
/bin/bash scripts/distribution/Bootstrap.sh --publish
test "$(grep -c '^publish .*--tag bootstrap .*--dry-run' "$RELEASE_DIR/bootstrap-calls")" = 5
test "$(grep -c '^publish .*--tag bootstrap .*--ignore-scripts$' "$RELEASE_DIR/bootstrap-calls")" = 5
