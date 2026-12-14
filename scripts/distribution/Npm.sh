#!/usr/bin/env bash
# Only promote a complete set with the signed bytes. A retry may fill gaps, never replace a version.
set -euo pipefail
mode=${1:?Expected prepare, stage or promote}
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
  stage|promote)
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

for id in "${ids[@]}"; do
  name="@envoyos/$id"
  archive="envoyos-$id-$version.tgz"
  url="$registry/@envoyos%2f$id/$version"
  status=$(curl -sS --retry 3 -o "$work/info" -w '%{http_code}' "$url")
  if [[ "$status" == 404 && "$mode" == stage ]]; then
    npm publish "$dir/$archive" --registry="$registry" --access public --ignore-scripts --provenance --tag candidate
  elif [[ "$status" != 200 ]]; then
    echo "Cannot verify $name@$version (HTTP $status)" >&2
    exit 1
  fi
  hash=$(awk -v file="$archive" '$2==file {print $1}' "$dir/npm-integrity.txt")
  curl -fsS --retry 5 --retry-all-errors "$url" -o "$work/info"
  jq -e --arg hash "$hash" --arg name "$name" --arg v "$version" '
    .name == $name and .version == $v and .dist.integrity == $hash and
    .dist.attestations.provenance.predicateType == "https://slsa.dev/provenance/v1"
  ' "$work/info" >/dev/null || { echo "Integrity or provenance mismatch for $name@$version" >&2; exit 1; }
  curl -fsS --retry 5 --retry-all-errors "$registry/$name/-/$id-$version.tgz" -o "$work/$archive"
  cmp "$work/$archive" "$dir/$archive"
done
if [[ "$mode" == promote ]]; then
  for id in "${ids[@]}"; do
    npm dist-tag add "@envoyos/$id@$version" "$tag" --registry="$registry"
    curl -fsS --retry 3 "$registry/-/package/@envoyos%2f$id/dist-tags" |
      jq -e --arg tag "$tag" --arg version "$version" '.[$tag] == $version' >/dev/null
  done
fi
