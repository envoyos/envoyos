#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/perf/local.sh
port=$(sed -n 's/^BENCH_PORT=//p' "$dir/env")
secret=$(sed -n 's/^SAMPLE_SECRET=//p' "$dir/env")
[[ $port =~ ^[0-9]+$ && $secret =~ ^[a-f0-9]{48}$ ]] || exit 2
file="$dir/sample.bin"
trap 'rm -f "$file"' EXIT
dd if=/dev/zero of="$file" bs=1048576 count=16 2>/dev/null
curl --config - --silent --show-error --fail --max-time 45 --noproxy '*' \
  --connect-to "storage.example.test:443:127.0.0.1:$port" --cacert "$dir/tls.crt" \
  --aws-sigv4 aws:amz:us-east-1:s3 --upload-file "$file" --limit-rate 2M \
  --output /dev/null --write-out '%{http_code} %{size_upload} %{time_total}\n' \
  https://storage.example.test/workspace/sample.bin <<CONFIG
user = "workspace:$secret"
CONFIG
