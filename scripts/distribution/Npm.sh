#!/usr/bin/env bash
# Publish tested archives directly. Registry propagation is checked separately by Release smoke.
set -euo pipefail
mode=${1:?Expected prepare or publish}
dir=${RELEASE_DIR:?}
version=$(jq -er .version release.json)
channel=$(cat "$dir/channel")
registry=https://registry.npmjs.org
case "$channel" in
  stable) tag=latest ;;
  beta|rc) tag=$channel ;;
  *) exit 1 ;;
esac
[[ "$version" == "$(jq -er .version apps/cli/package.json)" ]]
case "$mode" in
  prepare) ;;
  publish)
    [[ "$GITHUB_REPOSITORY" == envoyos/envoyos && "$GITHUB_REF" == refs/heads/main && "$GITHUB_ACTIONS" == true ]]
    [[ -n "${ACTIONS_ID_TOKEN_REQUEST_URL:?Missing GitHub OIDC permission}" ]]
    ;;
  *) exit 2 ;;
esac
work=$(mktemp -d "$dir/npm.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
ids=(sdk runtime testing react ui)
for id in "${ids[@]}"; do
  archive="envoyos-$id-$version.tgz"
  tar -xOf "$dir/$archive" package/package.json | jq -e --arg name "@envoyos/$id" --arg version "$version" '
    .name == $name and .version == $version and .private == false and
    .repository.url == "git+https://github.com/envoyos/envoyos.git" and .publishConfig.access == "public"
  ' >/dev/null
  hash=$(openssl dgst -sha512 -binary "$dir/$archive" | openssl base64 -A)
  echo "sha512-$hash  $archive" >> "$work/npm-integrity.txt"
done
if [[ "$mode" == prepare ]]; then
  mv "$work/npm-integrity.txt" "$dir/npm-integrity.txt"
  exit 0
fi
cmp "$work/npm-integrity.txt" "$dir/npm-integrity.txt"

# A manual recovery can reuse only the exact archives acknowledged by the earlier publish job.
: >"$work/accepted"
read -r -a accepted <<<"${NPM_ACCEPTED:-}"
for hash in ${accepted[@]+"${accepted[@]}"}; do
  [[ "$hash" =~ ^sha512-[A-Za-z0-9+/]{86}==$ ]] || exit 2
  grep -F "$hash  " "$work/npm-integrity.txt" >>"$work/accepted" || {
    echo "Prior npm archive does not match this build" >&2
    exit 1
  }
done

for id in "${ids[@]}"; do
  archive="envoyos-$id-$version.tgz"
  if grep -Fq "  $archive" "$work/accepted"; then
    npm dist-tag add "@envoyos/$id@$version" "$tag" --registry="$registry"
  else
    npm publish "$dir/$archive" --registry="$registry" --access public --ignore-scripts --provenance --tag "$tag"
  fi
  awk -v file="$archive" '$2==file {print "Accepted " file ": " $1}' "$work/npm-integrity.txt"
done
