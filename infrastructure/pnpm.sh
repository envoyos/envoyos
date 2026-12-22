#!/bin/sh
# Install the pnpm release that package.json pins, after checking its tarball against the pinned SHA-512.
# Node 26 images ship no Corepack, so the hash in `packageManager` is checked here.
set -eu
spec=$(node -p 'require("./package.json").packageManager')
version=${spec#pnpm@}
version=${version%%+*}
hash=${spec#*+sha512.}
[ "$hash" != "$spec" ] || { echo "packageManager has no sha512 hash: $spec" >&2; exit 1; }
work=$(mktemp -d)
npm pack --silent --pack-destination "$work" "pnpm@$version" >/dev/null
echo "$hash  $work/pnpm-$version.tgz" | sha512sum -c --quiet -
npm install --global --no-fund --no-audit "$work/pnpm-$version.tgz"
rm -rf "$work"
