---
name: setup-envoyos
description: Plan, install, verify, update or recover a self-hosted EnvoyOS instance. Use when an owner wants a VPS or Dokploy deployment, optional apps, provider choices, branding or a safe upgrade.
---

# Set up EnvoyOS

Work from the repository root, at the revision you are installing. The goal is a working installation the owner can update and recover. Keep the deployment directory outside the checkout.

## Establish scope

Inspect the target with the access the owner granted. Determine whether this is a new install, an existing deployment or a restore. Look for an existing installation directory, running containers, volumes, reverse proxy and backup records. Never run initialization over an existing instance.

Ask only for missing decisions, in one short message:

- **Host**: which domain, server and DNS account? Who terminates HTTPS? Which changes and costs are approved?
- **Apps**: the signed release and trusted publisher key for each app, its origin and its grants.
- **Identity**: public name, icon, logo, theme, language, time zone and support links.
- **Services**: where files and backups live, and whether logs, traces, email, AI prompts or search content may leave the host.
- **Operations**: who approves upgrades, new apps and downtime, and where failure notices go.

Stop for missing authority before provisioning, changing DNS, replacing data or spending money. Use a private secret channel. Never request or print passwords, API keys, the bootstrap secret or recovery codes in chat.

## Choose the path

There are two deployment paths:

- **Portable installer** on a Linux VPS or PC: the `envoyos` CLI and [the portable services](infrastructure/portable/compose.yaml).
- **Dokploy**: the maintenance Compose template from the release.

## Install with the CLI

1. Confirm the CPU architecture, disk space, Docker Engine, Compose v2, tar, curl and OpenSSL 3. Check for port conflicts. Keep PostgreSQL, cache and Docker private.
2. Confirm the release and publisher key through independent channels. Stop on a signature, version or digest mismatch.
3. Initialize a new private directory with the permanent Home hostname, without a scheme or port. Keep automatic updates off unless approved.
4. Run `envoyos config example`, edit the generated `.env` and keep the feed, keys and host settings. Run `envoyos config validate`, then deploy.
5. Run `envoyos doctor` and `envoyos app list`. Set up DNS and HTTPS for the root, `api`, `console`, `share` and `mcp`. Give each installed app its own origin. Preserve the Host header and streaming to the loopback edge.
6. Enroll and verify.

## Enroll and verify

1. Before starting a public install, use protected setup or restrict traffic to the owner. Check `https://api.<domain>/health/ready`.
2. In browser mode the first visitor can claim a fresh installation for 10 minutes. The owner chooses the workspace name, creates their username and password and saves the recovery codes offline. The setup then asks for file storage, backups, AI, Telegram, Axiom and apps. The owner enters those keys there and can leave any of them for later.
3. Test a fresh sign-in, Console, enabled apps and a denied request without a session. Exercise a sample share and revoke it. Check persistence across an approved restart.
4. Verify an isolated restore of the database and files. Leave the owner a secret-free record of URLs, versions, health results, backup location and restore evidence.

## Update an installation

Take a verified backup first. Run `envoyos update check`, then `envoyos update plan`, then `envoyos update apply "$VERSION"`. For environment changes run `envoyos config validate`, `envoyos config plan` and `envoyos config apply`. On failure, stop writes and preserve the original volumes.
