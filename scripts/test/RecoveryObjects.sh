# Sourced by RecoverKit.sh after provisioning the disposable database and private network.
# This project alone owns the archive, object source and replacement target.
scratch="$work/storage"
mkdir "$scratch"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=files.test' -addext 'subjectAltName=DNS:files.test' -keyout "$scratch/key" -out "$scratch/cert" 2>/dev/null
chmod 644 "$scratch/cert"
printf 'https://files.test {\n tls /tls/cert /tls/key\n reverse_proxy weed:8333\n}\n' >"$scratch/Caddyfile"
secret=$(openssl rand -hex 16)
network="${source_project}_providers"
docker network inspect "$network" >/dev/null 2>&1 || docker network create "$network" --label com.docker.compose.project="$source_project"
docker run -d --rm --network "$network" --network-alias weed --name "$source_project-weed" --label com.docker.compose.project="$source_project" -e AWS_ACCESS_KEY_ID=workspace -e AWS_SECRET_ACCESS_KEY="$secret" chrislusf/seaweedfs:4.57@sha256:ac75168c58bd25cb9a01ae7e41647373c53a20894ed5696f3aa2d17f12a29e6f mini -dir=/data -ip.bind=0.0.0.0 -bucket=workspace -admin.ui=false -webdav=false >/dev/null
docker run -d --rm --network "$network" --network-alias files.test --name "$source_project-proxy" --label com.docker.compose.project="$source_project" -v "$scratch:/tls:ro" caddy@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 caddy run --config /tls/Caddyfile >/dev/null
s3() { docker exec "$source_project-weed" curl -fsS --aws-sigv4 aws:amz:us-east-1:s3 -u "workspace:$secret" "$@"; }
for i in $(seq 1 20);do s3 http://localhost:8333/workspace/ >/dev/null 2>&1 && break; sleep 1; done
s3 -X PUT http://localhost:8333/offsite
s3 -X PUT http://localhost:8333/replacement
s3 -X PUT --data-binary "This is the original Tide asset." -H "Content-Type: text/plain" http://localhost:8333/workspace/primary/products/tide/review.txt
s3 -X PUT --data-binary "managed object" http://localhost:8333/workspace/primary/blob1
sha=$(printf 'managed object'|shasum -a 256|awk '{print $1}')
compose exec -T postgres psql -Xwq -U postgres -d workspace -v ON_ERROR_STOP=1 <<SQL
INSERT INTO storage.blobs(id,app,owner,bytes,sha256,location,key,created_at) values ('00000000-0000-4000-8000-000000000018','journal','test',14,'$sha','primary','blob1',0);
INSERT INTO storage.objects(id,app,owner,bytes,sha256,name,media_type,blob_id,root_id,version,created_at) values ('00000000-0000-4000-8000-000000000019','journal','test',14,'$sha','doc','text/plain','00000000-0000-4000-8000-000000000018','00000000-0000-4000-8000-000000000019',1,0);
SQL
cat >backup.env <<EOF
BACKUP_ENDPOINT=https://files.test
BACKUP_BUCKET=offsite
BACKUP_ACCESS_KEY_ID=workspace
BACKUP_SECRET_ACCESS_KEY=$secret
BACKUP_OBJECT_ENDPOINT=https://files.test
BACKUP_OBJECT_REGION=us-east-1
BACKUP_OBJECT_BUCKET=workspace
BACKUP_OBJECT_ACCESS_KEY_ID=workspace
BACKUP_OBJECT_SECRET_ACCESS_KEY=$secret
RESTORE_OBJECT_ENDPOINT=https://files.test
RESTORE_OBJECT_REGION=us-east-1
RESTORE_OBJECT_BUCKET=replacement
RESTORE_OBJECT_ACCESS_KEY_ID=workspace
RESTORE_OBJECT_SECRET_ACCESS_KEY=$secret
NODE_EXTRA_CA_CERTS=/tmp/root.crt
SSL_CERT_FILE=/tmp/root.crt
EOF
export BACKUP_ENV=$PWD/backup.env
run(){ compose run --rm --no-deps -T -v "$scratch/cert:/tmp/root.crt:ro" "$@"; }
run backup backup now >"$work/first"
grep '"fetched"' "$work/first" | jq -ce 'select(.objects == 2 and .fetched == 2)'
# The staging volume keeps archived objects, so an unchanged run fetches nothing.
run backup backup now >"$work/repeat"
grep '"fetched"' "$work/repeat" | jq -ce 'select(.objects == 2 and .fetched == 0 and .fetchedBytes == 0 and .removed == 0)'
run backup backup drill
run backup backup check
id=$(run backup backup list|jq -er '.[0]|select(.tags|index("objects"))|.id')
run --entrypoint sh backup -c 'cat /reports/inventory.json; jq -e ".copied == 2 and .complete and .remote == 1" /reports/inventory.json'
snapshots=$(run backup backup list | jq -c '[.[].id]')
# Force a real pack upload to fail, then interrupt Restic during its retry window.
cat >"$scratch/Caddyfile" <<'CADDY'
https://files.test {
  tls /tls/cert /tls/key
  @pack {
    method PUT POST
    path /offsite/postgres/data/*
    file {
      root /tls
      try_files /interrupt
    }
  }
  handle @pack {
    respond "upload interrupted" 503
  }
  handle {
    reverse_proxy weed:8333
  }
  log {
    format filter {
      wrap json
      fields {
        request>headers delete
      }
    }
  }
}
CADDY
docker exec "$source_project-proxy" caddy reload --config /tls/Caddyfile
touch "$scratch/interrupt"
run --name "$source_project-interrupt" backup backup now >"$work/interruption" 2>&1 &
job=$!
for i in $(seq 1 80); do
  if docker logs "$source_project-proxy" 2>&1 | grep 'offsite/postgres/data/' | grep -q '"status":503'; then
    docker exec "$source_project-interrupt" sh -ec '
      for f in /proc/[0-9]*/comm; do
        if [ "$(cat "$f")" = restic ]; then pid=${f%/comm}; kill -TERM "${pid##*/}"; exit 0; fi
      done
      exit 1
    '
    rm "$scratch/interrupt"
    break
  fi
  sleep 0.5
done
test ! -f "$scratch/interrupt"
if wait "$job"; then echo "upload not interrupted"; exit 1; fi
run --entrypoint sh backup -ec 'jq -e ".ok==false and .reason==\"repository\"" /reports/snapshot.json'
test "$snapshots" = "$(run backup backup list | jq -c '[.[].id]')"
echo 'Interrupted repository upload preserved earlier snapshot'
# A file the bucket never held leaves coverage incomplete. Archived files stay covered by their copies.
missing=$(printf 'missing object'|shasum -a 256|awk '{print $1}')
compose exec -T postgres psql -Xwq -U postgres -d workspace -v ON_ERROR_STOP=1 <<SQL
INSERT INTO storage.blobs(id,app,owner,bytes,sha256,location,key,created_at) values ('00000000-0000-4000-8000-000000000020','journal','test',14,'$missing','primary','blob2',0);
INSERT INTO storage.objects(id,app,owner,bytes,sha256,name,media_type,blob_id,root_id,version,created_at) values ('00000000-0000-4000-8000-000000000021','journal','test',14,'$missing','missing','text/plain','00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000021',1,0);
SQL
if run backup backup now; then echo 'should have refused'; exit 2; fi
run --entrypoint sh backup -c 'cat /reports/inventory.json; jq -e ".copied == 2 and .expected == 3 and (.complete|not)" /reports/inventory.json'
partial=$(run backup backup list|jq -er '.[]|select(.tags|index("incomplete"))|.id')
if run backup backup drill "$partial" >"$work/refusal" 2>&1; then exit 1; fi
grep -q 'Incomplete object coverage' "$work/refusal"
run backup backup drill
docker volume create --label com.docker.compose.project="$source_project" "$source_project-target" >/dev/null
run --entrypoint sh -v "$source_project-target:/restore" provision -ec 'mkdir /restore/19; chown postgres:postgres /restore/19'
run -v "$source_project-target:/restore" backup backup recover "$id"
run backup backup publish-files
if run backup backup publish-files >"$work/refusal" 2>&1; then exit 1; fi
grep -q 'must be empty' "$work/refusal"
test "$(s3 http://localhost:8333/replacement/primary/blob1)" = 'managed object'
test "$(s3 http://localhost:8333/replacement/primary/products/tide/review.txt)" = 'This is the original Tide asset.'
echo 'S3 HTTPS, missing-file refusal and byte recovery passed.'
