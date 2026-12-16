# Install an independent app

Run owner commands in the private installation directory on the Docker host. Keep this directory in encrypted backups. It holds credentials, reviewed plans and rollback pointers. The API never needs a Docker socket.

## Publish a signed release

Generate an Ed25519 key once. Keep it outside the application checkout and back it up separately. Publish the printed fingerprint through a second channel your users trust.

```sh
envoyos app keygen ../publisher.pem
envoyos app release --dry-run
docker buildx build --push --metadata-file ../journal-build.json -t ghcr.io/author/journal:0.0.1 .
DIGEST=$(node -p "require('../journal-build.json')['containerimage.digest'].split(':')[1]")
envoyos app sign --key ../publisher.pem --image "ghcr.io/author/journal@sha256:$DIGEST"
```

Run these commands in the application directory after signing in to your registry. Replace `author` with your namespace and match the image tag to the application version. The command reads the registry digest from Buildx metadata. For private dependencies use the [registry secret](../development/standalone.md#build-for-a-second-machine). Distribute `release.json`. Sign each version with the same key. The CLI accepts immutable images on GHCR, Docker Hub and GitLab's registry. The signer binds the built manifest, version, permissions, API and image. Use `--minimum` and `--maximum` for the supported database schema range. Both default to 1. Updates require overlapping ranges. Preserve the previous version's ability to read the database during rollback.

## Review and install

Check the fingerprint independently. A signature proves the publisher signed the descriptor. You still need to trust the image with application data and outbound network access. Choose a dedicated host for untrusted workloads.

```sh
envoyos app inspect release.json
envoyos app install release.json --plan --port 4201
envoyos app install release.json --apply "$APPROVAL" --publisher "$FINGERPRINT"
envoyos app doctor journal
```

Review the required grants, previous grants, database, image and route. Optional capabilities require an explicit comma-separated `--grant` during planning. Copy `approval` from the plan into `APPROVAL`. Set `FINGERPRINT` to the verified publisher fingerprint. Changing the release or registry revision requires a fresh plan.

Before applying, route HTTPS for the printed origin to the selected loopback port. Use a different port per application. The default hostname is the app ID under the installation domain. To change it, supply `--origin https://journal.example.org` during planning. Use a single unused subdomain. The host verifies the public health response before activation.

Managed Compose creates a private network and two logins for a dedicated database. It starts the pinned image once with only the migration URL on that network, then launches the API with a separate runtime URL. The migrator has two connections and the runtime has twelve. All managed apps share one PostgreSQL instance. The host reserves 24 connections for Core, engine and recovery plus PostgreSQL reserved slots. With 100 total and three reserved slots, five apps fit. Review memory and connection usage before raising the limit. The generated API checks every migration checksum before reporting ready. Keep the cluster dedicated to EnvoyOS. The host refuses to provision roles that could connect to another database. Back up before updates.

## Manual Compose or Dokploy

On a separately managed core stack, use one private working directory and append `--project <compose-project> --domain example.org` to every owner command. The [Dokploy template](dokploy.md) names the required services `server` and `postgres`. For managed apps, use the commands above with those project and domain flags. The CLI creates the database and roles. Route the app hostname to the chosen host port. Keep the CLI working directory in your encrypted backup.

Use the following procedure only if you operate the app container and database yourself.

1. Add `--manual` to the plan. Apply the approval as above.
2. Use the printed `compose.json` as the app's Compose definition. Supply the private `ENVOYOS_CREDENTIAL` from the adjacent `app.env` and a dedicated `DATABASE_URL`. Provision and back up this database separately. Never give the app the core database credentials.
3. Run `node dist/server/Migrate.js` in the pinned image with a separate migrator URL. Give this login schema creation rights on its own database. Grant the runtime login schema usage, table reads and writes, and sequence usage. Revoke writes on `public.app_migrations`. Run the server with the runtime login. Repeat this step before upgrades.
4. Route the approved HTTPS origin to service `app` on port 4100. The adjacent Caddyfile shows the upstream. Keep forwarded host and origin intact.
5. Repeat the apply command with `--finish`. The operator checks the app ID, format, readiness and version.

## Operate and recover

Use `envoyos app list` to check revision and status. For updates, replace `install` with `update` in both commands and review the origin, mode and optional grants again. An update keeps the current port unless you pass `--port`. Repeat an interrupted apply to resume. A managed startup or public health failure cancels the operation and restores the previous deployment. Review a fresh plan before retrying. Append `--abort` to cancel a pending deployment. Managed deployments restart the previous version on abort. For manual deployments restore the previous image and private environment yourself. Neither path reverses a committed database migration.

```sh
envoyos app lock journal --name "My journal"
envoyos app lock journal
envoyos app disable journal
envoyos app enable journal
envoyos app disable journal
envoyos app remove journal
envoyos app purge journal --confirm "$INSTALLATION_UUID"
```

Omit the name to unlock editing. Disable revokes access. The managed host service checks active origins, reports availability and stops disabled workloads. It skips pending deployments. Run `envoyos app sync` to reconcile immediately. Stop and start manual deployments in their own environment. Remove retains the data. Purge permanently deletes the managed database and local state. Delete external databases and services separately.

## Review access

Open **Console → Applications**. Select the app to review grants, simulate access or invite a reader. Confirm a claimed invitation in Guests. Only invite a reader to an app that implements guest access. Journal readers can see the whole collection.

Each confirmed invitation for an installed app expires independently. If a guest has several invitations, the host checks for one that covers the requested operation. Revoking a temporary grant leaves any other active grants in place.

Health checks suspend access while the app is unavailable and preserve the installation revision. A change to the installation revision ends existing app sessions. Sign in again through Home. Protected streams recheck their session every five seconds. For sensitive downloads, serve the bytes through a protected route and check access on each read. A recipient can keep downloaded copies. Previously issued storage links remain usable until their own expiry.

The history panel exports up to 1,000 recent events. The database retains older events and keeps them after purge. Export before purging if you need a copy accessible outside PostgreSQL.
