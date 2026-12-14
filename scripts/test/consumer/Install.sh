set -euo pipefail
npm install --global pnpm@12.29.0
node Registry.mjs &
registry=$!
trap 'kill "$registry"' EXIT
until test -e .npmrc; do kill -0 "$registry"; sleep 0.1; done
export HOME="$PWD/home"
mkdir "$HOME"
cp .npmrc "$HOME/.npmrc"
for app in journal notebook workerapp; do
  case "$app" in
    journal) mode=system ;;
    notebook) mode=custom ;;
    workerapp) mode=headless ;;
  esac
  node envoyos.mjs create app "$app" "--$mode" --lockfile
  (
    cd "$app"
    test -s pnpm-lock.yaml
    pnpm install --frozen-lockfile
    cp ../Boundary.txt test/Boundary.ts
    if test "$mode" = system; then
      version=$(node -p "require('../glass-ui.json').version")
      pnpm add --save-exact "@envoyos/glass-ui@$version"
      cp ../Exports.mjs .
      node Exports.mjs
      pnpm exec tsc --ignoreConfig --strict --noEmit --module esnext --moduleResolution bundler --target es2022 --types node,vite/client test/Exports.ts
    fi
    node ../envoyos.mjs app release --dry-run
    if test "$mode" = system; then
      cp ../Smoke.mjs .
      node Smoke.mjs
    elif test "$mode" = headless; then
      test ! -e node_modules/react
    else
      test ! -e node_modules/@envoyos/ui
      test ! -e node_modules/@envoyos/glass-ui
    fi
  )
done
