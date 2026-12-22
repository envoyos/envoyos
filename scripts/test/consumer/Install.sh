set -euo pipefail
npm install --global pnpm@12.29.0
node Registry.mjs &
registry=$!
trap 'kill "$registry"' EXIT
until test -e .npmrc; do kill -0 "$registry"; sleep 0.1; done
export HOME="$PWD/home"
mkdir "$HOME"
cp .npmrc "$HOME/.npmrc"
node envoyos.mjs create --help > create-help
grep -q -- '--profile' create-help
node envoyos.mjs app release --help > release-help
grep -q -- '--dry-run' release-help

for profile in data background static; do
  for mode in system custom headless; do
    if test "$profile:$mode" = static:headless; then continue; fi
    app="$profile-$mode"
    args=("--profile" "$profile" "--$mode")
    if test "$profile:$mode" = data:system; then
      app=notes
      args=()
    fi
    node envoyos.mjs create app "$app" "${args[@]}" --lockfile
    (
      cd "$app"
      test -s pnpm-lock.yaml
      pnpm install --frozen-lockfile
      if test "$profile" != static; then
        cp ../Boundary.txt test/Boundary.ts
      fi
      if test "$app" = notes || test "$app" = background-headless; then
        # Starters no longer depend on the testing kit. The smoke test and the export check use it.
        pnpm add --save-dev @envoyos/testing
      fi
      if test "$app" = notes; then
        cp ../Exports.mjs .
        node Exports.mjs
        node --conditions=browser --input-type=module -e '
          import assert from "node:assert/strict"
          assert.throws(() => import.meta.resolve("@envoyos/runtime/Session"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" })
        '
        pnpm exec tsc --ignoreConfig --strict --noEmit --module esnext --moduleResolution bundler --target es2022 --types node,vite/client test/Exports.ts
      fi
      if test "$mode" = headless; then
        test ! -e node_modules/react
      elif test "$mode" = custom; then
        test ! -e node_modules/@envoyos/ui
      fi
      node ../envoyos.mjs app release --dry-run
      node ../Artifacts.mjs "$profile" "$mode"
      if test "$app" = notes || test "$app" = background-headless; then
        cp ../Smoke.mjs ../Installed.mjs .
        if test "$profile" = background; then export DATABASE_URL="${DATABASE_URL%/*}/background"; fi
        node Smoke.mjs
      fi
      echo "Verified $profile $mode"
    )
  done
done

# Each cross-app example builds from the packed release, type-checks and passes its own tests.
for example in provides uses subscribes; do
  app="example-$example"
  node envoyos.mjs create app "$app" --profile background --headless --example "$example" --lockfile
  (
    cd "$app"
    pnpm install --frozen-lockfile
    pnpm check
    echo "Verified the $example example"
  )
done
