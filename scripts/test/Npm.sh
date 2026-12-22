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
mkdir package .changeset
cp "$root/.changeset/config.json" .changeset/
echo '{"name":"fixture","private":true}' >package.json
printf 'packages:\n  - packages/*\n' >pnpm-workspace.yaml
for id in sdk runtime testing react ui preview; do
  jq --arg v "$version" '.version=$v' "$root/packages/$id/package.json" >package/package.json
  mkdir -p "packages/$id"
  cp package/package.json "packages/$id/"
  tar -czf "artifacts/envoyos-$id-$version.tgz" package
done
export CALLS="$work/calls"
cat >pnpm <<'PNPM'
#!/usr/bin/env bash
set -eu
if [[ $1 == --version || $1 == -v ]]; then echo 12.29.0; exit; fi
[[ $1 == publish && -f $2 && $2 == *.tgz ]] || exit 99
echo "$@" >>"$CALLS"
if [[ $2 == *"${fail:-never}"* ]]; then exit 17; fi
PNPM
cat >npm <<'NPM'
#!/usr/bin/env bash
set -eu
[[ $1 == dist-tag ]] || exit 99
echo "$@" >>"$CALLS"
NPM
printf '%s\n' '#!/bin/sh' 'exit 99' >curl
chmod +x curl npm pnpm
publisher="$root/scripts/distribution/Npm.sh"
publish() {
  "$root/node_modules/.bin/changeset" publish --from-pack-dir artifacts --no-git-tag
}
bash "$publisher" prepare
bash "$publisher" plan
publish
test "$(grep -c '^publish .* --access public --tag beta ' calls)" = 6
: >calls
if fail=sdk publish; then exit 1; fi
test "$(wc -l <calls)" -eq 1
: >calls
sdk=$(awk 'NR==1 {print $1}' artifacts/npm-integrity.txt)
NPM_ACCEPTED="$sdk" bash "$publisher" plan
publish
test "$(grep -c '^publish .* --access public --tag beta ' calls)" = 5
grep -q "^dist-tag add @envoyos/sdk@$version beta " calls
if grep -q '^publish .*envoyos-sdk-' calls; then exit 1; fi
: >calls
if NPM_ACCEPTED="$sdk sha512-$(openssl rand -base64 64 | tr -d '\n')" bash "$publisher" plan; then exit 1; fi
test ! -s calls
printf x >>artifacts/npm-integrity.txt
if bash "$publisher" plan; then exit 1; fi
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
test "$(grep -c '^publish .*--tag bootstrap .*--dry-run' "$RELEASE_DIR/bootstrap-calls")" = 6
test "$(grep -c '^publish .*--tag bootstrap .*--ignore-scripts$' "$RELEASE_DIR/bootstrap-calls")" = 6
