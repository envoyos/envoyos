#!/usr/bin/env bash
# Reserve the public names without shipping workspace code or moving latest.
set -euo pipefail
registry=https://registry.npmjs.org
mode=${1:---dry-run}
flags=(--registry="$registry" --tag bootstrap --access public --ignore-scripts)
case "$mode" in
  --dry-run) flags+=(--dry-run) ;;
  --publish) npm whoami --registry="$registry" ;;
  *) echo 'Usage: bash scripts/distribution/Bootstrap.sh [--dry-run | --publish]' >&2; exit 2 ;;
esac
mkdir -p research/scratchpad
stage=$(mktemp -d "$PWD/research/scratchpad/bootstrap.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
for id in sdk runtime testing react ui preview; do
  name="@envoyos/$id"
  if [[ $mode == --publish ]]; then
    status=$(curl -sS --retry 3 -o "$stage/metadata" -w '%{http_code}' "$registry/@envoyos%2f$id")
    case "$status" in
      404) ;;
      200)
        jq -e --arg name "$name" '.versions["0.0.0"] | .name == $name and .repository.url == "git+https://github.com/envoyos/envoyos.git"' "$stage/metadata" >/dev/null
        echo "Already bootstrapped $name"
        continue ;;
      *) echo "$name returned HTTP $status" >&2; exit 1 ;;
    esac
  fi
  mkdir "$stage/$id"
  cp LICENSE "$stage/$id"
  jq -e --arg name "$name" 'select(.name == $name and .private == false) |
    {name,version:"0.0.0",license,repository,description:"EnvoyOS name reservation. No runtime is included.",exports:{}}' \
    "packages/$id/package.json" > "$stage/$id/package.json"
  echo "# $name" > "$stage/$id/README.md"
  echo 'Reserved for EnvoyOS. This bootstrap version has no implementation.' >> "$stage/$id/README.md"
  (cd "$stage/$id" && npm publish "${flags[@]}")
done
