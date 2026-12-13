# Set up my personal OS

Give this file and the repository to your agent. The agent prepares the deployment, verifies it and leaves you a repeatable update procedure. You create the passkey privately.

## Interview the owner

Inspect the target and existing configuration with permission. Ask only what you cannot determine. Offer a recommendation when the owner has no preference.

- Is this a fresh install, an update or a restore? Which domain, DNS provider and server or hosting account should I use? Who manages HTTPS? What may I provision and spend?
- Which apps do you want? Home and Auth share a domain. The edge serves static sign-in at `/auth` and Share on its own subdomain. Console administers the installation. Tide is optional and keeps its own logo.
- Do you want a public display name and a photo or logo on Home and Console? The default is a neutral mark. Both fields are optional. The image is cropped square during enrollment. Use a public CDN only if requested.
- Where should I store files and backups? Which providers may receive logs, traces, email, search content and AI requests? What retention, region and monthly limits apply?
- How much downtime is acceptable? How should I notify you of new releases? Who approves updates and new apps?

Summarize the choices, expected costs, data leaving the host and any changes to existing services. Obtain approval for changes outside the owner's authorization. Use a private secret store or secure input. Never request keys, enrollment secrets or recovery codes in chat.

## Choose the deployment

For a new VPS with a published release, follow the [signed installer guide](docs/operations/osctl.md). Confirm the publisher key independently. Use the provider and enrollment sections below. Run `./osctl bootstrap` in place of the container command. Use the same guide for updates and recovery. Keep automatic updates off unless the owner approves downtime.

For an unpublished build, another orchestrator or a custom deployment, use the source instructions below.

## Build from source

Keep a private deployment directory outside the checkout. Save the chosen revision, domain, enabled apps, provider names, secret references, persistent volume names, routes, backup policy and update commands there. Keep the checkout clean. If an installation exists, identify its credentials and volumes before proceeding. Use [recovery](docs/operations/recovery.md) for a restore.

1. Choose an approved release or commit. Build the [server](infrastructure/server.Dockerfile) with `REVISION` set to the commit SHA. Run `pnpm install --frozen-lockfile` and `pnpm build` with the [pinned tools](README.md#install) on a clean builder. Keep the server image and static files together by revision. Use verified prebuilt artifacts when the release supplies them.
2. Generate the files for the owner's platform. On a VPS start with [PostgreSQL and provisioning](infrastructure/compose.yaml) and the [private runtime](infrastructure/compose.runtime.yaml). Put overrides in the private directory. For another orchestrator translate the services, secret mounts, health checks and startup order. [Linux host setup](docs/operations/host.md) and [Dokploy](docs/operations/dokploy.md) are optional recipes.
3. Use a dedicated PostgreSQL cluster with pgvector and persistent storage. Create independent passwords for PostgreSQL, runtime, migrations and the engine, and a separate vault key ring. Follow the [secret format](docs/operations/host.md#prepare-encrypted-configuration). Preserve these values through upgrades. Back them up encrypted off the host.
4. Set `DOMAIN` to the permanent hostname without a scheme or port. Set `IMAGE` to the verified server reference. Keep `FIXTURES=false`. Set `DISABLED` to the comma-separated IDs of unwanted apps. Omit their public routes too. Copy the contents of `apps/home/dist/web` (includes Auth), `apps/share/dist/web`, `apps/console/dist/web` and enabled `modules/<app>/web/dist/web` to the matching `/srv/products/<id>` directories inside the edge container. The default host mount is `/srv/personal-os/products`.
5. Follow [the route map](infrastructure/caddy/production.Caddyfile). Terminate HTTPS at the owner's proxy or tunnel and preserve the Host header to the private edge on port 8080. Route the main domain, `api`, `console`, `share`, `mcp` and enabled app hosts. For direct uploads to external storage, set `SHARE_STORAGE_ORIGIN` on the manual edge to the HTTPS origin used in signed URLs. The installer derives this for supported storage providers. Preserve streaming. Keep the database, cache and server private. The base runtime publishes no ports and isolates the server. Add the ingress connection and outbound access needed for selected providers.
6. Validate the rendered configuration privately. With Compose, use the same project name, environment and ordered file list for every command. Run `config --quiet`, start PostgreSQL, run `run --rm provision` for initial setup, then `run --rm migrate` and `up -d --wait server edge`. Start any selected dependencies first. Stop on failed provisioning or migration.

## Connect the chosen services

Use the [provider settings](docs/infrastructure.md) for exact keys. Keep optional services unconfigured until chosen. Check the effective server environment because explicit Compose settings override env files.

- [Telemetry](docs/operations/monitoring.md) defaults to local memory. For Axiom configure ingestion and separate read access for Console. For Grafana connect the selected logs, traces and metrics endpoints.
- [Storage](docs/storage.md) supports R2, S3 and MinIO. Configure browser access and test a signed upload and download. Use separate [backup and recovery credentials](docs/operations/recovery.md). Verify a restore before relying on backups.
- Start with in-memory cache and PostgreSQL search on a single server. Add [Valkey](infrastructure/compose.cache.yaml) or other providers when needed. Configure mail, integrations and [file processing](docs/processing.md) only for requested features.
- For AI, help the owner connect providers in Console, assign model profiles to app roles and set spending limits. Keep provider keys out of browser builds.

## Enroll and verify

Check `https://api.<domain>/health/ready` and open `https://<domain>/auth`. Have the owner run `node apps/server/dist/Bootstrap.js` privately in the server container. The secret expires in 15 minutes. Under **More options**, select **Set up or recover access**. Enter the secret and optional name and image. Select **Enroll owner**, save recovery codes offline and add a second passkey.

Verify sign-in in a private window, Home, Console, branding and each enabled app. Review **Settings → Infrastructure**. Exercise the selected providers with permitted sample data. Restart the services and verify persistence. Record the URLs, release, checks, failures, backup location and exact start, stop, update and recovery commands. Leave secret values out of the report.

## Update a source installation

Compare the installed revision with the owner's approved release. Read migration and configuration changes. List new apps and their permissions, hosts, costs and external services. Keep new apps disabled unless approved. Preserve the domain, keys, volumes and existing app choices.

Take a verified recovery point. Stage matching server and web artifacts alongside the previous release. Rehearse migrations against a restored copy. Apply the candidate migration once, start the matching server and switch the web files and routes. Repeat the checks above without enrolling again. Record the new revision only after they pass.

On failure, stop writes. Roll back the server and web files together only if the previous server accepts the migrated schema and history. Otherwise use the [recovery procedure](docs/operations/recovery.md). The [release rehearsal](docs/operations/release.md) demonstrates static activation with fixtures. It does not upgrade the backend.
