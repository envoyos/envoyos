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

Use this procedure for a manual installation. The fixture symlink above only stages test applications. Production Caddy reads static files from `/srv/personal-os/products` on the host.

1. Run `pnpm build` for the same revision as the server. Copy the contents of `apps/home/dist/web`, `apps/console/dist/web` and `apps/share/dist/web` to the `home/`, `console/` and `share/` directories under that mount. Home includes `/auth`. Copy each enabled web product from `dist/products/<id>` to its matching directory.
2. Set `DOMAIN` to the permanent Home hostname. Set `DISABLED` to the comma-separated IDs of products to omit. Match the enabled hosts in the [edge configuration](../../infrastructure/caddy/production.Caddyfile). If uploads go directly to object storage, set `SHARE_STORAGE_ORIGIN` to the HTTPS origin in signed upload URLs.
3. Keep provider settings in `/run/personal-os/providers.env`, telemetry settings in `/run/personal-os/telemetry.env` and Tide settings in `/run/personal-os/tide.env`. The runtime also reads optional `intelligence.env` and `integrations.env` in the same directory. Use a stable random `TIDE_AUDIT_IP_SALT` and check `TIDE_EXTENSION_ORIGIN` against the installed extension ID. Keep the files private. The server needs a network path to any selected external providers.
4. Combine `infrastructure/compose.yaml` with `infrastructure/compose.runtime.yaml`. Set `IMAGE` to the verified image reference pinned by digest. Validate with `docker compose -f infrastructure/compose.yaml -f infrastructure/compose.runtime.yaml config --quiet`. The runtime publishes no host ports. It mounts the runtime password and the credential vault key ring and excludes fixture routes and migrations. After [host provisioning](host.md), run the migration container from the same release before starting the API. Use the same Compose project and volume as the provisioned database.

```sh
docker compose -f infrastructure/compose.yaml -f infrastructure/compose.runtime.yaml run --rm -T migrate
docker compose -f infrastructure/compose.yaml -f infrastructure/compose.runtime.yaml up -d --wait server edge
```

Attach the tunnel connector to the edge network and preserve the incoming Host. The example in `infrastructure/cloudflared/config.example.yaml` allows `example.com` and the `api`, `console`, `share` and `mcp` subdomains. Add a route for each enabled product. Configure DNS and credentials separately. After startup, check `https://api.example.com/health/ready` and [enroll the owner](../platform/identity.md#enroll-the-owner).

Before rolling back a database-backed release, check the previous server can read and write the current schema. Stop if compatibility is unknown. The startup check rejects a different migration history. Rehearse a rollback build with matching migration files and compatible readers.
