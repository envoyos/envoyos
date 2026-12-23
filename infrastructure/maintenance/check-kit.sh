#!/bin/sh
# The operator chose a local kit. Accept only ordinary files in the expected volumes.
set -eu
umask 077
entries=$(mktemp)
paths=$(mktemp)
trap 'rm -f "$entries" "$paths"' EXIT
tar -tvf "$1" >"$entries"
tar -tf "$1" >"$paths"
if grep -qv '^[-d]' "$entries" || grep -Ev '^(admin|migrate|server|backup|managed|providers)/|^kit-format$' "$paths" >/dev/null ||
   grep -Eq '(^|/)\.\.(/|$)|\\' "$paths"; then
  echo "Unexpected entry in recovery kit." >&2
  exit 1
fi

# The kit layout is versioned. Another format is refused rather than read as this one.
test "$(tar -xOf "$1" kit-format 2>/dev/null)" = 1 || { echo "Unsupported recovery kit format." >&2; exit 1; }

for path in managed/evidence/generation managed/evidence/vault server/vault; do
  grep -Fxq "$path" "$paths" || exit 1
done
test "$(tar -xOf "$1" server/vault | sha256sum | cut -d' ' -f1)" = "$(tar -xOf "$1" managed/evidence/vault)"
