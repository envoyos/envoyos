#!/bin/sh
# Run the pinned CLI in a separate Git repository. Never mutate the checkout.
set -eu
mkdir -p research/scratchpad
root=$PWD
work=$(mktemp -d "$root/research/scratchpad/train.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/.changeset"
cp .changeset/config.json "$work/.changeset/"
cd "$work"
printf "packages:\n  - packages/*\n" >pnpm-workspace.yaml
git init -q -b main
git config user.name 'Release test'
git config user.email 'release@example.invalid'
printf '%s\n' '{"name":"fixture","private":true,"workspaces":["packages/*"]}' >package.json
for name in sdk runtime testing ui glass-ui react cli; do
  mkdir -p "packages/$name"
  private=false
  if [ "$name" = cli ]; then private=true; fi
  printf '{"name":"@envoyos/%s","version":"0.0.1","private":%s,"files":["index.js"]}\n' "$name" "$private" > "packages/$name/package.json"
  echo 'export {}' > "packages/$name/index.js"
done
git add .
git commit -qm initial
changeset="$root/node_modules/.bin/changeset"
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
  jq -es --arg v "$expected" 'length == 7 and all(.[]; .version == $v)' packages/*/package.json >/dev/null
  git add .
  git commit --allow-empty -qm "$expected"
}
if "$changeset" version >empty.log 2>&1; then exit 1; fi
awk '/No unreleased changesets found/{ok=1} END {exit !ok}' empty.log
git diff --exit-code
"$changeset" pre enter beta
advance 0.1.0-beta.0 sdk
advance 0.1.0-beta.1 glass-ui
advance 0.1.0-beta.2 cli
"$changeset" pre exit
"$changeset" pre enter rc
advance 0.1.0-rc.3 sdk cli
"$changeset" pre exit
advance 0.1.0
mkdir archives
for name in sdk runtime testing ui glass-ui react; do
  (cd "packages/$name" && npm pack --ignore-scripts --silent --pack-destination ../../archives)
  tar -xOf "archives/envoyos-$name-0.1.0.tgz" package/package.json |
    jq -e --arg n "@envoyos/$name" '.private == false and .version == "0.1.0" and .name == $n' >/dev/null
done
test "$(find archives -name '*.tgz' | wc -l)" -eq 6
git tag v0.1.0
test "$(git tag)" = v0.1.0
