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
if [[ $1 == publish && $2 == *"${fail:-never}"* ]]; then exit 17; fi
NPM
printf '%s\n' '#!/bin/sh' 'exit 99' >curl
chmod +x curl npm
publisher="$root/scripts/distribution/Npm.sh"
bash "$publisher" prepare
bash "$publisher" publish
test "$(grep -c '^publish .* --provenance --tag beta$' calls)" = 5
: >calls
if fail=runtime bash "$publisher" publish; then exit 1; fi
test "$(wc -l <calls)" -eq 2
: >calls
sdk=$(awk 'NR==1 {print $1}' artifacts/npm-integrity.txt)
NPM_ACCEPTED="$sdk" bash "$publisher" publish
test "$(grep -c '^publish .* --provenance --tag beta$' calls)" = 4
grep -q "^dist-tag add @envoyos/sdk@$version beta " calls
: >calls
if NPM_ACCEPTED="$sdk sha512-$(openssl rand -base64 64 | tr -d '\n')" bash "$publisher" publish; then exit 1; fi
test ! -s calls
printf x >>artifacts/npm-integrity.txt
if bash "$publisher" publish; then exit 1; fi
test ! -s calls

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
