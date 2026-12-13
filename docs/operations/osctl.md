# Install and update with osctl

Use a Linux AMD64 or ARM64 host with Docker Engine, Compose v2, tar and Node.js 26.15 or later. Run the installer as one private account with Docker access. Terminate HTTPS at your proxy. Keep PostgreSQL, Valkey and the Docker daemon private.

For an existing installation, [change the configuration](#configure-the-installation) or [review a release](#updates-and-apps). Run initialization only in a new directory.

## First install

[Verify and extract the installer](publishing.md#verify-the-first-download). Keep that download directory separate. Set `DOMAIN` to the permanent Home hostname and `FEED` to the publisher's HTTPS channel directory, for example `https://github.com/OWNER/REPOSITORY/releases/download/channels`.

From the verified download directory run

```sh
installer="$PWD/scripts/dist/osctl.mjs"
key="$PWD/publisher.pem"
mkdir -m 700 "$HOME/personal-os"
cd "$HOME/personal-os"
node "$installer" init --domain "$DOMAIN" --feed "$FEED" --key "$key"
```

Add `--valkey` to init for a private Valkey instance. The defaults are stable releases, manual approval and loopback port 8080. Use `--port` to change the port. Keep the generated keys and the audit salt in `env/tide.env`. Edit `.env` before deploying. `OS_APPS=` enables only core services. Set `OS_APPS=tide` to include Tide. Keep the domain permanent because passkeys depend on it.

```sh
node "$installer" config validate
node "$installer" deploy
./osctl doctor
./osctl apps list
```

Deploy installs the current signed channel release. It creates the databases and installs the matching CLI. Run subsequent commands inside the private installation directory. Use `./osctl stop` and `./osctl start` for maintenance.

Route Home, api, console, share, mcp and each enabled app subdomain to `127.0.0.1:8080` through your TLS proxy. Preserve the original Host header and streaming. Run `./osctl bootstrap` privately and [enroll the owner](../../SKILLS.md#enroll-and-verify).

## Configure the installation

Use one setting per line. Quote values containing `#`. Keys must be unique across loaded files. Keep host settings in `.env`. Add [provider variables](../platform/infrastructure.md) there or in `env/infrastructure.env`. Each enabled app can also read its own `env/<id>.env` file, which accepts only that app's prefix. The host reads these files without shell expansion.

```dotenv
# .env
OS_NAME="My workspace"
OS_APPS=tide
OS_ACCENT="#6366F1"
OS_ICON=/branding/icon.png

# Optional overrides, here or in env/tide.env
TIDE_SUBDOMAIN=social
TIDE_NAME=Social
```

Use `HOME_`, `AUTH_`, `CONSOLE_`, `SHARE_` or an enabled product prefix for overrides. Set `NAME` for the display name, `SEO_TITLE`, `SEO_DESCRIPTION` and `SEO_IMAGE` for link previews, and `ICON`, `LOGO` and `LOGO_DARK` for artwork. For example, `AUTH_TITLE` sets the sign-in heading and `AUTH_PASSKEY_NAME` sets the passkey label. Use HTTPS image URLs without credentials, queries or fragments, or local files up to 8 MiB. Home handles sign-in at `/auth`. Use `AUTH_` settings for the account screen. Keep the web image available during recovery.

Use Console for AI connections, model profiles, role assignments, budgets and storage quotas. Tide runs without AI. Configure its drafting and classification roles independently.

Put local images in `branding/` under the installation directory. Use regular files readable by the containers. Set up DNS and TLS for any new hostname before applying. Keep credentials out of this directory and all branding fields.

```sh
./osctl config example --full
./osctl config example --app tide
./osctl config validate
./osctl config plan
./osctl config apply
./osctl doctor
```

The example lists host and public identity keys. Validation checks the host, app selection and branding files. Verify provider connections in Console after startup. The plan shows changed keys without their values. Apply can restart services. It saves the last healthy environment in private `state/installation.json` for maintenance and recovery. Never edit or share generated state. A failed restart attempts to reuse the last healthy settings. Keep copies of replaced images and back up files before changing storage providers. Applying configuration does not move stored objects.

## Updates and apps

Schedule this command every minute under the installation account with Node and Docker on its PATH.

```sh
cd "$HOME/personal-os" && ./osctl service --once
```

Each run processes a pending Console request or checks the feed when six hours have elapsed. Console shows the last result under Updates. The server has no Docker socket. Pause the schedule for manual maintenance. A continuous `./osctl service` process needs restarting after an upgrade to load the new CLI.

```sh
./osctl update check
./osctl update plan
./osctl update apply "$VERSION"
./osctl doctor
./osctl apps list
./osctl apps enable tide
./osctl apps disable tide
```

Use the exact version from the plan without a leading v. Apply stops writes, archives PostgreSQL, restores into a fresh volume, migrates the copy and waits for healthy services. Allow downtime for the full copy. A failed migration or startup attempts to restart the previous stack. Verify public routes and sign-in after every change.

App changes through Console and the CLI update `OS_APPS` in `.env` after health checks pass. Apply pending edits first. New apps stay disabled. After upgrading, review the app's requirements and add DNS and TLS before enabling its ID in Console or with the CLI. Disabling an app retains its data. Tide keeps its own name and logo.

To opt into automatic maintenance, set `OS_UPDATE_MODE=auto` in `.env` and run `./osctl config apply`. Leave it at `notify` if downtime requires approval. Use `OS_UPDATE_CHANNEL` to select `stable` or `beta`. Switching feeds cannot downgrade an installation. Wait for a newer stable version before leaving beta.

## Recovery

Pause scheduled checks and apply notify mode before recovery. Disable any apps missing from the target release first. Keep a private encrypted off-host copy of the installation directory including its secrets, backups and signed releases. Back up object storage separately with versioning. Never share this directory or commit it.

- `./osctl backup` stops the stack briefly and verifies a local PostgreSQL cluster archive. Save the printed backup ID. This excludes files in object storage.
- `./osctl rollback` switches to the previous release using current records only when migration histories match.
- `./osctl restore "$BACKUP_ID" --confirm` replaces the current database with the selected snapshot and its matching release. Later writes will be absent. Restore the corresponding object versions separately. Test this on an isolated host before relying on it.

Check `./osctl doctor`, sign in and read representative files. Previous volumes and local archives consume disk until you remove them. Check volume IDs in `state.json` and verify off-host recovery before retiring any copy. If the host crashed with an `.operation` lock, check for running jobs and reconcile the active containers against `state.json` before removing the stale lock.
