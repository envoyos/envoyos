#!/bin/sh
# Check that an idle backup scheduler starts no Node process. Pass the maintenance image, or any image with
# sh, jq, flock and sha256sum. A second argument runs `backup.sh due` that many times and prints the Node starts.
set -eu
image=${1:?Provide an image with sh, jq, flock and sha256sum}
passes=${2:-}
root=$(cd "$(dirname "$0")/../.." && pwd)

docker run --rm -i --network none --user 0 --entrypoint sh \
  -e PASSES="$passes" -v "$root/infrastructure/maintenance:/maintenance:ro" "$image" -s <<'SH'
set -eu
mkdir -p /stub /var/lib/postgresql /reports /evidence /providers
# The stub answers like a configured off-site destination. restic fails, as an unreachable provider would.
cat >/stub/node <<'NODE'
#!/bin/sh
echo "$*" >>/tmp/node.log
echo '{"bucket":"replica","endpoint":"https://replica.example","access":"a","secret":"s","region":"auto","days":"30"}'
NODE
printf '#!/bin/sh\nexit 1\n' >/stub/restic
chmod +x /stub/node /stub/restic
export PATH="/stub:$PATH"

cd /var/lib/postgresql
echo $(( ($(date +%s) + 10800) / 86400 )) >completed
printf '%064d\n' 1 >last-snapshot
date +%s >last-drill
echo generation >/evidence/generation
echo '{"generation":"generation"}' >/reports/inventory.json
echo '{"status":{"revision":1}}' >/providers/settings.json
: >/tmp/node.log
due() { sh /maintenance/backup.sh due 2>/dev/null; }

if [ -n "$PASSES" ]; then
  due
  : >/tmp/node.log
  for _ in $(seq "$PASSES"); do due; done
  echo "$(wc -l </tmp/node.log | tr -d ' ') Node starts in $PASSES idle passes"
  exit
fi

# A copy that has never been attempted is due, so it opens the credentials once.
due
grep -q credentials /tmp/node.log || { echo "The first copy did not open the credentials." >&2; exit 1; }
test -s last-attempt || { echo "The failed copy left no attempt record." >&2; exit 1; }

# Today's backup is done and the failed copy is backing off. Nothing may start Node.
: >/tmp/node.log
due
due
if [ -s /tmp/node.log ]; then
  echo "An idle scheduler pass started Node:" >&2
  cat /tmp/node.log >&2
  exit 1
fi
echo "An idle backup scheduler starts no Node process."
SH
