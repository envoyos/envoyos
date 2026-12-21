# Install an independent app

See [application updates](application-updates.md), [recovery points](application-recovery.md), [resource limits and alerts](host-health.md) and [provider credentials](managed-providers.md).

## Install from Console

Use a fresh EnvoyOS installation with its application agent running. Sign in as the owner and open **Console → Applications**.

1. Choose **Review Tide** or import a signed release JSON file under 150 kB. If the bundled version lacks a database profile, **Find signed Tide release** checks GitHub for a newer release signed by the pinned Tide publisher. When none is available, import a compatible signed release. The host must be able to pull its image.
2. Use the app name as the subdomain or enter another available label before review. With managed HTTPS, point DNS at the host. Console checks the record during review and requests the certificate on approval. With an external proxy, route that exact hostname over HTTPS to the existing EnvoyOS edge. With Dokploy select service `edge`, port 8080. With a tunnel or standalone reverse proxy, target the same upstream as Home and preserve the Host header. A wildcard route works if you own all its subdomains. Keep unrelated routes separate.
3. Check the publisher fingerprint, release and image digests, permission changes, network access, schema range and resource limits. Review shows free space on the PostgreSQL volume and the space needed for a safe update. The agent checks again before installation and rejects images over 2 GiB. **Decline review** discards the pending approval and leaves the installed version running. For private releases, enter the publisher fingerprint obtained independently. Choose optional permissions and review the resulting plan. An approval expires after ten minutes. Host changes and database downloads require a recent owner sign-in.
4. Enter app settings. Tide needs a newer signed release than the bundled beta.2. Console shows the signed Chromium ID and creates a private audit salt. Storage uses Core. Grant `intelligence.use` or `notifications.send` only if needed. Set model profiles, budgets and provider credentials in Console.
5. Approve installation. The agent checks the exact [HTTPS route](setup.md#verify-and-enroll) before provisioning. For a server app, the agent provisions a database and restricted logins on the shared PostgreSQL server, migrates, starts the container and checks the public health endpoint. During staging the edge only exposes the health check and its routing challenge. Core activation opens the app. Watch operation history, then choose **Open app**. Save a new encrypted kit and matching snapshot after changes.

To pair Tide, verify and unpack `extension.zip` from the matching release. Load it in Chromium. Check the ID in `chrome://extensions` against the one in Console. In Tide, open **Settings**, then **Devices**. Choose **Pair the extension**. Enter the Tide address and the one-time code in the extension popup.

## Public static tools

Install a signed static release through Console on a managed edge. The manual server CLI cannot host static tools. Anyone with the URL can read the files. Home lists the tool, but opening it grants no session or private API access. Use a data app for private content.

The agent copies the pinned image’s `/public` directory without running its program. Supply `index.html` and hashed Vite files in `assets/` only. The limit is 128 regular files and 16 MiB per tool. Links, source maps and nested directories are refused. Use local scripts, styles, fonts and images. The edge blocks inline scripts, external requests, framing and form submissions.

The edge serves the site from temporary storage and the agent restores it after edge recreation. Choose **Pause** or **Disable** to remove the route. There is no app container left running, database, app credential, export or database recovery point. Browser storage stays on the device. Keep the signed image available for recovery.

## Server apps

The app has no public port. Each app has a private database network and a separate connection to the edge. Console shows remaining PostgreSQL slots. Each app reserves its approved runtime pool. Two migration connections are shared across the host. The signed recommendation is the default. Review, apply, resource edits and recovery enforce the signed minimum. Choose a new release if one lacks a database profile. Check available host memory and CPU too.

**Network trust.** A managed server manifest can declare `outbound: []` to use only the internal database and edge networks. A nonempty list declares the HTTPS origins the publisher expects to contact. The host still attaches an unrestricted outbound network for a nonempty or omitted list. It does not filter connections by destination. A change to this declaration requires review. Install only trusted code. The app can read its own data and credentials and use its approved Core services.

**Check readiness.** Host health distinguishes the process, database, issuer and worker. A saturated pool can leave HTTP responsive. Close long transactions or raise the pool after checking free slots. Restore matching migrations when the schema differs. For a private issuer failure check Core, the edge and the app network. For a public issuer check Core, TLS and DNS. Check worker permissions separately. Optional AI or file failures leave the app available. Unknown means the app has no observation yet. Stale diagnostics require a fresh host check. The agent restarts stopped processes with backoff and leaves a running process alone during a dependency outage.

**Manage an app.** Pause stops the container and removes its route. Restart recreates the existing release. Updating replaces the release and can run migrations. A failed readiness check rolls back to the previous deployment when available. Disable also revokes access. Enable a disabled app before an update. To update, review the same subdomain and publisher, then check the entire grant list again. Unchecked optional permissions are removed. Repair pulls the approved image and checks the app. In Settings, leave a saved value blank to keep it. Clear it explicitly to remove it. The host keeps the prior settings until the replacement passes its health check. Operation receipts omit setting values.

**Remove an app.** Export creates a PostgreSQL custom archive available for 15 minutes. Save external files separately. Disable and uninstall to keep the database and stored files. Reinstall with the same publisher and a compatible schema to reuse them. [Permanent deletion](host-health.md#pause-or-uninstall-an-app) drops the database and retires Core files for this installation. Backups and external services remain.

**Host access.** The agent is a trusted administrator with Docker socket access. Keep the host dedicated to trusted workloads. The API can submit constrained, authenticated operations and read receipts. Only the agent runs Docker. Keep the Compose project name and domain stable across recovery. The encrypted kit includes managed state under `state/managed` on CLI hosts or the `agent` volume on Dokploy. Take the kit when no operation is in progress. After restoring a matching cluster and kit, check external files and start each managed app explicitly. The agent rebuilds its route on startup.

## Command-line ownership

Use a separate CLI-managed installation only when you intend to operate that app outside Console. Keep one manager per app. Run owner commands in the private installation directory on the Docker host. Keep this directory in encrypted backups. It holds credentials, reviewed plans and rollback pointers. The API never needs a Docker socket.

## Declare application settings

App authors can include a `settings` array in the signed manifest. Start keys with the uppercase app ID followed by an underscore, replacing hyphens with underscores. For example, a Notes release can declare the following field.

```json
{ "key": "NOTES_TITLE", "label": "Notebook title", "kind": "text", "required": false }
```

Supported kinds are `text`, `secret`, `url` (HTTPS), `boolean`, `number`, `duration`, `extension-origin` and `select`. Only selects take a `choices` list. Values are single-line environment variables. Console displays which keys are configured and never reads back their values. Operators with Docker access can inspect the container environment.

For an `extension-origin` setting, sign the 32-letter Chromium ID as `extensionId`. Keep the extension key stable across releases. The host refuses a different ID for an existing setting. For a `secret` setting, use `generated: true` to create a random 32-byte value on first installation. The host keeps it across configuration changes, updates and reinstalls with retained data. Console cannot edit either value.

## Publish a signed release

Generate an Ed25519 key once. Keep it outside the application checkout and back it up separately. Publish the printed fingerprint through a second channel your users trust.

```sh
envoyos app keygen ../publisher.pem
envoyos app release --dry-run
docker buildx build --push --metadata-file ../notes-build.json -t ghcr.io/author/notes:0.0.1 .
DIGEST=$(node -p "require('../notes-build.json')['containerimage.digest'].split(':')[1]")
envoyos app sign --key ../publisher.pem --image "ghcr.io/author/notes@sha256:$DIGEST"
```

Run these commands in the application directory after signing in to your registry. Replace `author` with your namespace and match the image tag to the application version. The command reads the registry digest from Buildx metadata. For private dependencies use the [registry secret](../development/standalone.md#build-for-a-second-machine). Keep the UTF-8 descriptor within 128 KiB and the complete signed file within 150 kB. Distribute `release.json`. Sign each version with the same key. The CLI accepts immutable images on GHCR, Docker Hub and GitLab's registry. The signer binds the built manifest, version, permissions, API and image. Use `--minimum` and `--maximum` for the supported database schema range. Both default to 1. Updates require overlapping ranges. Preserve the previous version's ability to read the database during rollback.

## Review and install with the CLI

Check the fingerprint independently. A signature proves the publisher signed the descriptor. You still need to trust the image with application data and outbound network access. Choose a dedicated host for untrusted workloads.

```sh
envoyos app inspect release.json
envoyos app install release.json --plan --port 4201
envoyos app install release.json --apply "$APPROVAL" --publisher "$FINGERPRINT"
envoyos app doctor notes
```

Review the required grants, previous grants, database, image and route. Optional capabilities require an explicit comma-separated `--grant` during planning. Copy `approval` from the plan into `APPROVAL`. Set `FINGERPRINT` to the verified publisher fingerprint. Changing the release or registry revision requires a fresh plan.

Before applying, route HTTPS for the printed origin to the selected loopback port. Use a different port per application. The default hostname is the app ID under the installation domain. To change it, supply `--origin https://notes.example.org` during planning. Use a single unused subdomain. The host verifies the public health response before activation.

Managed Compose creates a private network and two logins for a dedicated database. It starts the pinned image once with only the migration URL on that network, then launches the API with a separate runtime URL. Only one managed migration runs per PostgreSQL container. If another app is migrating, let it finish before retrying. Each app keeps its own migrator credentials. Tide’s shared-execution manifest requires two runtime connections and recommends four. See [personal host sizing](personal-sizing.md) for limits and measured demand. The generated API checks every migration checksum before reporting ready. Keep the cluster dedicated to EnvoyOS. The host refuses to provision roles that could connect to another database. Back up before updates.

## Manual Compose or Dokploy

On a separately managed core stack, use one private working directory and append `--project <compose-project> --domain example.org` to every owner command. The [Dokploy template](dokploy.md) names the required services `server` and `postgres`. For managed apps, use the commands above with those project and domain flags. The CLI creates the database and roles. Route the app hostname to the chosen host port. Keep the CLI working directory in your encrypted backup.

Use the following procedure only if you operate the app container and database yourself.

1. Add `--manual` to the plan. Apply the approval as above.
2. Use the printed `compose.json` as the app's Compose definition. Supply the private `ENVOYOS_CREDENTIAL` from the adjacent `app.env` and a dedicated `DATABASE_URL`. Provision and back up this database separately. Never give the app the core database credentials.
3. Run `node dist/server/Migrate.js` in the pinned image with a separate migrator URL. Give this login schema creation rights on its own database. Grant the runtime login schema usage, table reads and writes, and sequence usage. Revoke writes on `public.app_migrations`. Run the server with the runtime login. Repeat this step before upgrades.
4. Route the approved HTTPS origin to service `app` on port 4100. The adjacent Caddyfile shows the upstream. Keep forwarded host and origin intact.
5. Repeat the apply command with `--finish`. The operator checks the app ID, format, readiness and version.

## Operate and recover

Use `envoyos app list` to check revision and status. For updates, replace `install` with `update` in both commands and review the origin, mode and optional grants again. An update keeps the current port unless you pass `--port`. Repeat an interrupted apply to resume. A managed startup or public health failure cancels the operation and restores the previous deployment. Review a fresh plan before retrying. Append `--abort` to cancel a pending deployment. Managed deployments restart the previous version on abort. For manual deployments restore the previous image and private environment yourself. The Console agent and CLI restore a pre-update database point on a failed candidate. With an external database in manual mode, restore a matching backup if migrations committed.

```sh
envoyos app lock notes --name "My notes"
envoyos app lock notes
envoyos app disable notes
envoyos app enable notes
envoyos app disable notes
envoyos app remove notes
envoyos app purge notes --confirm "$INSTALLATION_UUID"
```

Omit the name to unlock editing. Disable revokes access. The host agent checks active origins, reports availability and stops disabled workloads on each refresh. It skips pending deployments. The host service starts CLI-managed workloads after Core starts, updates, restores or restarts, and reports their health only when it starts them. Run `envoyos app sync` to reconcile immediately. Stop and start manual deployments in their own environment. Remove retains the data. Purge permanently deletes the managed database and local state. It retires the files and storage keys of every owner of the app. Delete external databases and services separately.

## Review access

Open **Console → Applications**. Select the app to review grants, simulate access or [invite a guest](../platform/identity.md#invite-a-family-member-or-tester). Only apps with a signed workspace declaration offer invitations. Confirm the intended recipient in **Guests**. Each guest can have one active workspace per installation. Reduce actions in place or revoke before changing workspaces. A previous app session cannot open a replacement workspace.

Health checks suspend access while the app is unavailable and preserve the installation revision. A change to the installation revision ends existing app sessions. Sign in again through Home. Apps cache a signed access decision for at most 15 seconds. Core pushes revocations to the app, so a revoked grant, a removed guest or a signed-out session blocks the next request within about a second. Protected streams end on the next check after such a change. For sensitive downloads, serve the bytes through a protected route and check access on each read. A recipient can keep downloaded copies. Previously issued storage links remain usable until their own expiry.

The history panel lists changes, logins and refused requests. Allowed requests leave no event. They update the app's **Last used** time, at most once a minute. The panel exports up to 1,000 recent events. The database retains older events and keeps them after purge. Export before purging if you need a copy accessible outside PostgreSQL.

## How managed apps reach Core

The host sets `ENVOYOS_TRANSPORT=private` in generated Compose. Install the matching edge and host together and rebuild apps with the matching runtime. Older runtime images can still use public HTTPS. Check the route in Host health after starting each app.

The agent attaches the edge to the installation's internal Docker bridge before starting the app. Docker resolves `<installation UUID>.issuer.invalid` on that bridge. The edge accepts plain HTTP on unpublished port 8081 from that bridge for three requests only.

- `GET /health/ready` checks Core readiness.
- `POST /installed/session` handles login exchange, signed access decisions, the revocation watch, telemetry batches, service calls and model streams.
- `POST /installed/worker` handles claims, renewals, results and job services.

Keep port 8081 private. Both containers must run on the same trusted host. The edge sets the upstream Host to the public API host. Core still checks the credential and installation. The browser uses public HTTPS for Home authorization, callbacks and app traffic. External models, presigned object transfers, remote storage, integrations and telemetry exports can still need outbound access.

The agent republishes an app's route when the edge restarts, PostgreSQL or the app container is replaced, or the domain changes. Otherwise it leaves the route alone. Streams can close. Reconnect and recheck access. If a write lost its reply, check its operation key before retrying. For rollback, stop new work and restore a matching verified host, edge and app configuration together. Never redirect an uncertain request to the other transport.
