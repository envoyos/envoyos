---
name: setup-envoyos
description: Plan, install, verify, update or recover a self-hosted EnvoyOS instance. Use when an owner wants a VPS or custom deployment, optional apps, provider choices, branding or a safe upgrade.
---

# Set up EnvoyOS

Work from the repository root. Use the instructions for the revision you are installing. The goal is a working installation the owner can update and recover. Keep the deployment directory outside the checkout.

## Establish scope

Read the [operator guide](docs/operations/installation.md). Inspect the target with the access the owner granted. Determine whether this is a new install, an existing deployment or a restore. Look for an existing installation directory, running containers, volumes, reverse proxy and backup records. Never run initialization over an existing instance.

Ask only for missing decisions. Group them in one short message.

- **Host** — Which permanent domain, server and DNS account should I use? Who terminates HTTPS? Which changes and costs have you approved?
- **Apps** — Ask for the signed release and trusted publisher key for each app. Confirm origins, grants and deployment mode before installing.
- **Identity** — Which public name, icon, logo, theme, language, time zone and support links should I use? Do you want separate names or preview images per app?
- **Services** — Where should files and backups live? May logs, traces, email, AI prompts or search content leave this host? Ask about region, retention and spending limits before selecting paid services.
- **Operations** — Who approves upgrades, new apps and downtime? Where should backup failures and update notices go?

Summarize the chosen architecture, costs, data destinations and any existing resources that will change. Stop for missing authority before provisioning, changing DNS, replacing data or spending money. Use a private secret channel. Never request or print passwords, API keys, the bootstrap secret or recovery codes in chat.

## Choose the path

| Situation                                    | Action                                                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Fresh Linux VPS with a signed release        | [Install a release](#install-a-release)                                                                            |
| Unpublished revision or custom orchestration | [Build from source](#build-from-source)                                                                            |
| Running instance                             | [Update an installation](#update-an-installation)                                                                  |
| Lost host or corrupted data                  | Fence writes. Follow [recovery](docs/operations/recovery.md) on isolated resources. Preserve the original volumes. |

## Install a release

1. Confirm the CPU architecture, disk space, Docker Engine, Compose v2, tar, curl and OpenSSL 3 against the [requirements](docs/operations/installation.md). Check for port conflicts. Keep PostgreSQL, cache and Docker private.
2. Confirm the release and publisher key through independent channels. [Verify the manifest and archive](docs/operations/publishing.md#verify-the-first-download) before running the installer. Stop on a signature, version or digest mismatch.
3. Follow [first install](docs/operations/installation.md#first-install) to initialize a new private directory. Use the approved permanent Home hostname without a scheme or port. Choose Valkey at initialization if requested. Keep automatic updates off unless approved.
4. From that directory, run the verified installer with `config example --full`. Edit the generated `.env`, preserving the feed, keys and host settings. Use [Configure services](#configure-services). Run `config validate` and then `deploy` with the verified installer. Subsequent commands use the installed `envoyos`.
5. Run `envoyos doctor` and `envoyos app list`. Set up DNS and HTTPS for the root, `api`, `console`, `share` and `mcp`. Give each [installed app](docs/operations/applications.md) its own origin and port. Preserve the Host header and streaming to the loopback edge. Use the configured port, which defaults to 8080.
6. [Enroll and verify](#enroll-and-verify).

## Build from source

Use an approved commit. Record its SHA, image digests, enabled apps, volumes and secret references in a private deployment directory. Keep infrastructure overrides there so updating the checkout will not overwrite them.

1. On a clean builder install the [pinned tools](README.md#preview-the-apps), then run `pnpm install --frozen-lockfile`, `pnpm check` and `pnpm build`. Build [the server](infrastructure/server.Dockerfile) from the repository root with `REVISION` set to the commit SHA. Build the [portable edge](infrastructure/portable/web.Dockerfile) from the same commit for runtime branding.
2. Use the [portable service definitions](infrastructure/portable/compose.yaml) as the contract for your orchestrator. Supply the generated inputs yourself when bypassing the installer. Keep public edge values separate from private server variables. For a manual systemd deployment, use the [private runtime](docs/operations/release.md#private-runtime) and its matching [route map](infrastructure/portable/Caddyfile).
3. Provision persistent PostgreSQL with pgvector. Create separate administrative, runtime, migration and engine credentials and a vault key ring. Follow the [host guide](docs/operations/host.md) for secret formats. Save an encrypted off-host copy. Keep fixtures disabled.
4. Configure the chosen services. Validate the combined deployment privately. With Compose, use the same project and ordered files for each command. Run `config --quiet`, start PostgreSQL and dependencies, then run the initial provisioner and migrations once. Stop on failure. Start the server and edge and wait for readiness.
5. Route HTTPS and [verify](#enroll-and-verify). Record the actual commands for this deployment, including backup, restore, upgrade and rollback.

## Configure services

For the portable installer, use one value per key across `.env` and `env/infrastructure.env`. Preserve the generated credentials and vault key ring. Adapt this example to approved choices.

```dotenv
OS_NAME="My workspace"
OS_DEFAULT_TIMEZONE=Asia/Kolkata
```

Use `config example --app home` or substitute `auth`, `console` or `share` to list supported fields. Place public artwork in `branding/`. Never put secrets in artwork, client bundles or branding fields.

- Follow [provider configuration](docs/platform/infrastructure.md). A single server can use memory cache and PostgreSQL search. Keep optional integrations off until approved.
- For [object storage](docs/platform/storage.md), verify signed uploads and downloads from each permitted browser origin. With the manual edge, set `SHARE_STORAGE_ORIGIN` to the HTTPS origin used in signed URLs. Use independent backup credentials.
- For [telemetry](docs/operations/monitoring.md), verify both ingestion and Console queries. Check that sample logs omit credentials.
- Configure [AI](docs/intelligence/ai.md) in Console. Connect the provider, create a model profile, grant each requested role and set budgets. Do not duplicate these settings in deployment files.

## Enroll and verify

1. Check `https://api.<domain>/health/ready` and open `https://<domain>/auth`. Verify the certificate and permanent hostname. Home and Auth use one router. Keep `/auth/authorize` and `/identity/*` on the API.
2. Use the [first installation checklist](docs/operations/setup.md) for portable CLI and Dokploy. Have the owner run the HTTPS check and bootstrap privately. For a manual server use `node apps/server/dist/Bootstrap.js` inside the manual server container. The owner enters the secret under **More options → Set up or recover access**, chooses an optional public name and image, then selects **Enroll owner**. Have them store recovery codes offline and add a second passkey.
3. Test a fresh sign-in, Console, enabled apps and a denied request without a session. Verify disabled hosts stay unavailable. Exercise a sample share and revoke it. Check branding, selected providers and persistence across an approved restart.
4. Verify an isolated restore of the database and files. Report any untested provider or recovery step. Leave the owner a secret-free record of URLs, versions, health results, backup location, restore evidence and routine commands.

## Add an independent app

Start with [the installation review](docs/operations/applications.md#review-and-install). Ask the owner to verify the publisher fingerprint through a second channel. Record the image digest, database owner, approved hostname, mandatory capabilities and optional grants. Keep the installation credential in the app server. A manual deployment needs its own database backup and migration step.

After activation, open Home and launch the app. Check its health, try a write and verify it survives restart. Use Console to review access and confirm that a disallowed operation fails. Keep AI, external accounts and messaging optional. Never treat a green health probe as proof that those services work.

## Update an installation

Preserve the domain, key material, volumes and app choices. Review migration changes and take a verified backup before applying anything. New apps require explicit approval.

- With the installer, run `envoyos update check`, then `envoyos update plan`. Apply the approved version with `envoyos update apply "$VERSION"`. Use `envoyos app list` to inspect installed apps. Check publisher, DNS, TLS and permissions before [installing an app](docs/operations/applications.md). For environment changes run `envoyos config validate`, `envoyos config plan` and `envoyos config apply`.
- For source deployments, stage matching images and web assets. Rehearse migrations on a restored copy. Apply once, switch the services together, then repeat verification without enrolling again.
- On failure, stop writes and preserve evidence. Roll back only when migration histories are compatible. Otherwise restore the matching database, object versions and release using the [recovery procedure](docs/operations/recovery.md). Never discard the original installation during diagnosis.
