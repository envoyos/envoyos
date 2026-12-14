# Rehearse a static fixture release

This rehearsal exercises Alpha and Beta in a clean checkout with Docker and pnpm. For production images, follow [Publish a signed release](publishing.md).

Use one immutable revision for the backend and both fixtures. Each fixture needs its HTML entry, Vite manifest, JavaScript, CSS and `revision.txt`. Choose a single local filesystem with hard links, symlinks and atomic rename. Give Caddy read-only access and allow only one writer.

## Stage the candidate

Run these commands at the repository root. Use the same value for `DISABLED` in the staging environment and on the backend. For example, `DISABLED=beta` omits Beta. Keep at least one frontend enabled for this rehearsal.

```sh
export REVISION=$(git rev-parse HEAD)
root="$PWD/research/scratchpad/rehearsal"
pnpm build
pnpm build:fixtures
docker build --build-arg REVISION="$REVISION" -t "workspace-server:$REVISION" -f infrastructure/server.Dockerfile .
image=$(docker image inspect "workspace-server:$REVISION" --format '{{.Id}}')
node scripts/dist/bin.js release stage --root "$root" --revision "$REVISION" \
  --domain os.localhost --image "$image"
cat "$root/releases/$REVISION/manifest.json"
```

The local image ID identifies a Docker image on this machine. Use the registry manifest digest for a distributed deployment. Keep a separate trusted copy of the release manifest. Its local checksum detects accidental changes. It cannot authenticate an untrusted writer.

Staging reads every declared chunk, including dynamic imports, before installing files. Identical repeats verify the existing release. A conflicting revision, reused asset URL with different bytes or incomplete build fails. Staging does not switch the active site.

## Activate and verify

For the isolated rehearsal only, set `FIXTURES=true`. Apply both migration streams to a disposable database and give each backend its runtime URL as described in [database operations](../platform/database.md). Start the candidate backend by its recorded digest with the same revision, `DOMAIN`, HTTPS port and disabled applications as the edge. Verify readiness and compare the image ID with the manifest. Check that the routing map matches Caddy and that the server remains compatible with already open clients. Keep the previous compatible backend available. The release command switches only the static site.

Mount the whole release directory in Caddy. Resolve each app under `current/<id>`. A mount of the resolved `current` directory alone would stay on the old revision.

```sh
node scripts/dist/bin.js release activate --root "$root" --revision "$REVISION"
readlink "$root/current"
```

Activation checks the route map, HTML and every file digest before switching one symlink. Confirm that both hosts load, navigate to a nested route and inspect the API revision. Leave an old tab on the initial page. After activating the next release, click Request details there. The old tab must still load its original lazy chunk. Leave the shared per-app asset directories intact while old clients and rollback targets need them.

## Roll back

Select a known good revision and verify its backend image, schema compatibility and routes. Restore the compatible backend and use the same activation command with the previous revision. Confirm the reported revision and both hosts again. If validation fails, leave the current pointer alone, restore damaged files from a trusted copy and repeat verification. Keep writers stopped if the old backend cannot safely use the current schema.

## Private runtime

Use the matching signed server and web images. The web image includes Home, Console, Share and the [edge routes](../../infrastructure/portable/Caddyfile). It renders page metadata and manifests on startup. Keep the reviewed checkout in a stable root-owned location such as `/opt/envoyos`.

1. Follow [host provisioning](host.md) to start PostgreSQL and restore the encrypted inputs. Keep the Compose project named `workspace` to reuse that database. The stack publishes no host ports.
2. As root, create `/run/envoyos/candidate.env` with mode `0600`. Replace the placeholders below with verified digests. Append any selected overlays to `COMPOSE_FILE` using absolute paths separated by colons. Include their interpolation variables here, such as `AXIOM_READ_TOKEN` for the Axiom overlay. Keep private values out of `appearance.env`. For local artwork, put readable public files in `/etc/envoyos/branding` and set paths such as `HOME_ICON=/branding/home.png` in `appearance.env`. The server mounts the directory read-only and serves configured assets through the edge. The provisioner creates the directory. On an older host, run `install -d -m 755 /etc/envoyos/branding` before upgrading.

```dotenv
COMPOSE_FILE=/opt/envoyos/infrastructure/compose.yaml:/opt/envoyos/infrastructure/compose.runtime.yaml
IMAGE=ghcr.io/envoyos/envoyos/server@sha256:<server-digest>
WEB_IMAGE=ghcr.io/envoyos/envoyos/web@sha256:<web-digest>
DOMAIN=example.com
OS_HOME_SUBDOMAIN=home
SHARE_STORAGE_ORIGIN=https://storage.example.com
```

3. Keep `DOMAIN` at the apex. Omit `OS_HOME_SUBDOMAIN` to serve Home and `/auth` at the apex or set it to `home` before enrollment for a separate landing page. Keep the original Home hostname for existing passkeys. Set `SHARE_STORAGE_ORIGIN` to the HTTPS origin used in signed upload URLs.
4. In the root Bash session from the host guide, validate the candidate, pull the verified images and migrate before activating it. Keep writers stopped for incompatible migrations.

```bash
set -euo pipefail
cd /etc/envoyos
candidate=/run/envoyos/candidate.env
docker compose --env-file "$candidate" config --quiet
docker compose --env-file "$candidate" pull
docker compose --env-file "$candidate" run --rm --no-deps -T migrate
sops encrypt --age "$(age-keygen -y host.age),${RECOVERY_RECIPIENT:?}" \
  --input-type binary --output-type json "$candidate" > compose.env.sops.json.new
mv compose.env.sops.json.new compose.env.sops.json
systemctl restart envoyos.service
docker compose --env-file /run/envoyos/compose.env ps
```

On each boot systemd restores the inputs, starts PostgreSQL, verifies logins and starts the selected services from local images. Migrations run only during the explicit upgrade step. Check `journalctl -u envoyos.service` if startup fails.

Attach the tunnel connector to the edge network and preserve the incoming Host. In the [tunnel example](../../infrastructure/cloudflared/config.example.yaml), choose the matching Home hostname and keep the API, Console, Share and MCP routes. Add a route for each independent product. Configure DNS and credentials separately. Check `https://api.example.com/health/ready` and [enroll the owner](../platform/identity.md#enroll-the-owner).

Before rolling back a database-backed release, check the previous server can read and write the current schema. Stop if compatibility is unknown. The startup check rejects a different migration history. Rehearse a rollback build with matching migration files and compatible readers.
