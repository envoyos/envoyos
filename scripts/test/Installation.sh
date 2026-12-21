#!/bin/sh
# Verify the installation images together before promoting a platform build.
set -eu
export OS_DOMAIN=example.test OS_HOME_SUBDOMAIN=home
project="envoyos-test-$(openssl rand -hex 10)"
compose() {
  docker compose --env-file /dev/null -p "$project" -f infrastructure/maintenance/compose.yaml "$@"
}
trap 'compose down -v --timeout 10' EXIT
compose up -d
compose exec -T agent test -S /var/run/docker.sock
for attempt in $(seq 1 90); do
  if compose exec -T server grep -q '"ok":true' /run/backup-reports/core/restore.json; then break; fi
  if [ "$attempt" = 90 ]; then compose logs --tail 30 backup; exit 1; fi
  sleep 2
done
compose exec -T edge node - <<'JS'
for (const name of ["home", "api", "console", "share"]) {
  const path = name === "api" ? "/health/ready" : "/"
  require("node:http").get("http://127.0.0.1:8080" + path, {
    headers: { host: name + ".example.test" }, signal: AbortSignal.timeout(5000)
  }, response => {
    response.resume()
    if (response.statusCode !== 200) throw new Error(name + " returned " + response.statusCode)
  })
}
JS
compose exec -T backup sh /maintenance/backup.sh check
compose exec -T server sh -ec 'test ! -e /keys/admin && test ! -e /keys/migrate && test ! -e /keys/backup'
compose run -T --rm --no-deps keys keys
if docker run --rm --network none --tmpfs /keys -v "${project}_database:/database:ro" "$MAINTENANCE_IMAGE" keys; then
  echo "Refusing to promote a build that silently replaces missing credentials" >&2
  exit 1
fi
compose run -T --rm --no-deps provision
compose run -T --rm --no-deps migrate
compose exec -T server node apps/server/bundle/Healthcheck.js
compose stop backup server
compose run -T --rm --no-deps -v "${project}_socket:/var/run/postgresql:ro" keys rotate
compose up -d --wait --wait-timeout 120 server
compose exec -T server node apps/server/bundle/Healthcheck.js
compose run --rm -T --no-deps backup backup list | grep -Eq '"id":"[a-f0-9]{64}"'
