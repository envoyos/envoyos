#!/bin/sh
# Exercise the actual archives without a network or the release signing secret.
set -eu
umask 077
output=$(mktemp -d "$RELEASE_DIR/smoke.XXXXXXXX")
trap 'rm -rf "$output"' EXIT
cp "$RELEASE_DIR"/envoyos*.tar.gz "$RELEASE_DIR/npm-integrity.txt" "$output"
cp infrastructure/maintenance/compose.yaml "$output/dokploy.yaml"
export RELEASE_DIR="$output"
openssl genpkey -algorithm Ed25519 -out "$output/test.key"
RELEASE_PUBLIC_KEY="$(openssl pkey -in "$output/test.key" -pubout)" \
  RELEASE_SIGNING_KEY="$(cat "$output/test.key")" \
  node --conditions=workspace-source scripts/distribution/Artifacts.ts

export HOME="$PWD/$output"
export PATH="$HOME:$PATH"
cat >"$HOME/curl" <<'CURL'
#!/bin/sh
set -eu
while [ "$#" -gt 0 ]; do
  case "$1" in
    https://*) url=$1 ;;
    -o) shift; dest=$1 ;;
  esac
  shift
done
cp "$HOME/${url##*/}" "$dest"
CURL
chmod +x "$HOME/curl"
sh "$output/install.sh" --help | grep -q 'external-proxy'
if sh "$output/install.sh" --check --domain 'bad/path'; then exit 1; fi
if sh "$output/install.sh" --domain example.org --dir "$HOME"; then exit 1; fi
if sh "$output/install.sh" --check --local --domain example.org; then exit 1; fi
if sh "$output/install.sh" --check --local --external-proxy; then exit 1; fi
if [ "$(uname -s)" = Linux ]; then
  # Check server options without contacting a real daemon or consuming a public DNS name.
  cat >"$HOME/docker" <<'DOCKER'
#!/bin/sh
case "$1" in
  context) echo unix:///var/run/docker.sock ;;
  info) echo linux ;;
  compose) echo 2.30.0 ;;
  ps) echo "${TEST_PORTS:-}" ;;
  *) exit 1 ;;
esac
DOCKER
  chmod +x "$HOME/docker"
  sh "$output/install.sh" --recover --check | grep -q '127.0.0.1:28443'
  if sh "$output/install.sh" --recover --local --check; then exit 1; fi
  if TEST_PORTS='127.0.0.1:28443->28443/tcp' sh "$output/install.sh" --recover --check; then exit 1; fi
  sh "$output/install.sh" --local --check | grep -q 'Preflight complete'
  if TEST_PORTS='127.0.0.1:443->443/tcp' sh "$output/install.sh" --local --check; then exit 1; fi
  test ! -e "$HOME/envoyos"
fi
test ! -e "$HOME/.local/bin/envoyos"
sh "$output/install.sh"
cli="$HOME/.local/bin/envoyos"
test "$("$cli" --version)" = "envoyos v$VERSION"
"$cli" context add demo https://example.org
"$cli" context list --json | grep -q 'https://example.org'
"$cli" apps --help | grep -q 'list .*enabled applications'
"$cli" recover-browser --help | grep -q "private recovery wizard"
"$cli" worker --help | grep -q 'pair'
"$cli" logs --help | grep -q 'follow'

for archive in "$output"/envoyos-*.tar.gz; do
  printf x >> "$archive"
done
if sh "$output/install.sh"; then echo 'Accepted a modified archive' >&2; exit 1; fi
printf x >> "$output/checksums.txt"
if sh "$output/install.sh"; then echo 'Accepted a modified manifest' >&2; exit 1; fi
test "$("$cli" --version)" = "envoyos v$VERSION"
