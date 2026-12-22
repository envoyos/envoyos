#!/bin/sh
# Run the pinned CLI in a separate Git repository. Never mutate the checkout.
set -eu
mkdir -p research/scratchpad
root=$PWD
work=$(mktemp -d "$root/research/scratchpad/train.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/.changeset" "$work/packages/protocol/src"
cp .changeset/config.json "$work/.changeset/"
cd "$work"
printf "packages:\n  - apps/*\n  - packages/*\n" >pnpm-workspace.yaml
git init -q -b main
git config user.name 'Release test'
git config user.email 'release@example.invalid'
printf '%s\n' '{"name":"@envoyos/workspace","version":"0.0.1","private":true,"workspaces":["apps/*","packages/*"]}' >package.json
for path in apps/cli packages/sdk packages/runtime packages/testing packages/ui packages/react packages/preview packages/protocol; do
  mkdir -p "$path"
  jq '{name,private,version:"0.0.1",dependencies:(.dependencies // {} | with_entries(select(.key == "@envoyos/sdk")))}' \
    "$root/$path/package.json" > "$path/package.json"
done
git add .
git commit -qm initial
changeset="$root/node_modules/.bin/changeset"
record="$root/scripts/distribution/Record.ts"
advance() {
  expected=$1
  shift
  if [ "$#" -gt 0 ]; then
    {
      echo '---'
      for name do printf '"@envoyos/%s": minor\n' "$name"; done
      printf '%s\n' '---' '' "Exercise $expected."
    } > ".changeset/release-$expected.md"
    git add .
    git commit -qm intent
  fi
  "$changeset" version
  node --conditions=workspace-source "$record" --write
  node --conditions=workspace-source "$record"
  for file in package.json apps/*/package.json packages/*/package.json; do
    jq -e --arg v "$expected" '.version == $v' "$file" >/dev/null
  done
  jq -e --arg v "$expected" '.version == $v and (.notes | contains("Updated dependencies") | not)' release.json >/dev/null
  git add .
  git commit -qm "$expected"
}
if "$changeset" version >empty.log 2>&1; then exit 1; fi
awk '/No unreleased changesets found/{ok=1} END {exit !ok}' empty.log
git diff --exit-code
"$changeset" pre enter beta
advance 0.1.0-beta.0 sdk
cp .changeset/pre/release-0.1.0-beta.0.md .changeset/
if node --conditions=workspace-source "$record" >error.log 2>&1; then exit 1; fi
grep -q 'already in prerelease history' error.log
rm .changeset/release-0.1.0-beta.0.md
advance 0.1.0-beta.1 protocol
advance 0.1.0-beta.2 cli
"$changeset" pre exit
"$changeset" pre enter rc
advance 0.1.0-rc.3 sdk cli
"$changeset" pre exit
advance 0.1.0
jq -e '.notes | split("Exercise ") | length == 5' release.json >/dev/null

echo '{}' >release.json
if node --conditions=workspace-source "$record" >error.log 2>&1; then exit 1; fi
grep -q 'Stale release record' error.log
git restore release.json
jq '.private = false' apps/cli/package.json >changed.json
mv changed.json apps/cli/package.json
if node --conditions=workspace-source "$record" >error.log 2>&1; then exit 1; fi
grep -q 'visibility in apps/cli' error.log
