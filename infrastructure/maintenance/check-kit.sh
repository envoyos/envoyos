#!/bin/sh
# The operator chose a local kit. Accept only ordinary files in the expected volumes.
set -eu
umask 077
tar -tvf "$1" >/tmp/entries
tar -tf "$1" >/tmp/paths
if grep -qv '^[-d]' /tmp/entries || grep -Ev '^(admin|migrate|server|backup|managed|providers)/' /tmp/paths >/dev/null ||
   grep -Eq '(^|/)\.\.(/|$)|\\' /tmp/paths; then
  echo "Unexpected entry in recovery kit." >&2
  exit 1
fi

for path in managed/evidence/generation managed/evidence/vault server/vault; do
  grep -Fxq "$path" /tmp/paths || exit 1
done
test "$(tar -xOf "$1" server/vault | sha256sum | cut -d' ' -f1)" = "$(tar -xOf "$1" managed/evidence/vault)"
