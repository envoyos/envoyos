#!/usr/bin/env bash
# Smoke tests use immutable versions so an older release can be checked after a channel advances.
set -euo pipefail
version=${VERSION:?Pass a version without the v prefix}
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(beta|rc)\.[0-9]+)?$ ]] || { echo "Invalid release version" >&2; exit 1; }

mkdir -p research/scratchpad
work=$(mktemp -d "$PWD/research/scratchpad/smoke.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
cd "$work"
gh release download "v$version" --repo envoyos/envoyos -p checksums.txt -p checksums.sig -p npm-integrity.txt
printf '%s\n' "${RELEASE_PUBLIC_KEY:?}" > release.pub
openssl pkeyutl -verify -pubin -inkey release.pub -rawin -in checksums.txt -sigfile checksums.sig
[[ "$(head -n 1 checksums.txt)" == "# envoyos $version" ]]
grep -Fxq "$(sha256sum npm-integrity.txt)" checksums.txt

registry=https://registry.npmjs.org
# npm serves a new version a little after the publish returns.
fetch=(curl -fsS --retry 12 --retry-delay 10 --retry-all-errors)
for id in sdk runtime testing react ui preview; do
  name="@envoyos/$id"
  archive="envoyos-$id-$version.tgz"
  echo "Checking $name@$version"
  "${fetch[@]}" "$registry/@envoyos%2f$id/$version" -o metadata.json
  "${fetch[@]}" "$registry/$name/-/$id-$version.tgz" -o "$archive"
  integrity="sha512-$(openssl dgst -sha512 -binary "$archive" | openssl base64 -A)"
  grep -Fxq "$integrity  $archive" npm-integrity.txt
  url=$(jq -er --arg name "$name" --arg version "$version" --arg hash "$integrity" '
    select(.name == $name and .version == $version and .dist.integrity == $hash)
    | .dist.attestations.url | select(startswith("https://registry.npmjs.org/-/npm/v1/attestations/"))
  ' metadata.json)

  # Match the SLSA subject and workflow to the exact bytes authenticated by the release key.
  digest=$(sha512sum "$archive" | cut -d' ' -f1)
  "${fetch[@]}" "$url" | jq -e --arg subject "pkg:npm/%40envoyos/$id@$version" --arg digest "$digest" '
    any(.attestations[] | select(.predicateType == "https://slsa.dev/provenance/v1")
      | .bundle.dsseEnvelope.payload | @base64d | fromjson;
      any(.subject[]; .name == $subject and .digest.sha512 == $digest) and
      (.predicate.buildDefinition.externalParameters.workflow |
        .repository == "https://github.com/envoyos/envoyos" and .path == ".github/workflows/release.yml"))
  ' >/dev/null || { echo "Unexpected provenance for $name@$version" >&2; exit 1; }
done
