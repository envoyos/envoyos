# Run a personal OS on a VPS

Use a Linux AMD64 or ARM64 host with Docker Engine, Compose v2, tar and Node.js 26.15 or later. Run these commands as one private account with Docker access. The public edge needs HTTPS. Keep PostgreSQL, Valkey and Docker private.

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

Add `--valkey` to init for a private Valkey instance. The defaults are stable releases, manual approval and loopback port 8080. Use `--port` to change the port. Keep the generated keys. Add the chosen [provider variables](../infrastructure.md) to `providers.env` without removing its generated salt.

```sh
node "$installer" deploy
./osctl doctor
./osctl apps list
```

Deploy installs the current signed channel release. It creates the databases and installs the matching CLI. Run subsequent commands inside the private installation directory. Use `./osctl stop` and `./osctl start` for maintenance.

Route Home, api, console, share, mcp and each enabled app subdomain to `127.0.0.1:8080` through your TLS proxy. Preserve the original Host header and streaming. Run `./osctl bootstrap` privately and [enroll the owner](../../SETUP.md#enroll-and-verify).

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

New apps stay disabled. After upgrading, review the app's requirements and add DNS and TLS before enabling its ID in Console or with the CLI. Disabling an app retains its data. Tide keeps its own name and logo.

To opt into automatic maintenance, set `mode` to `auto` in `installation.json`. Leave it at `notify` if downtime requires approval. Use `channel` to select `stable` or `beta`. Switching feeds cannot downgrade an installation. Wait for a newer stable version before leaving beta.

## Recovery

Pause scheduled checks and switch to notify before recovery. Keep a private encrypted off-host copy of the installation directory including its secrets, backups and signed releases. Back up object storage separately with versioning. Never share this directory or commit it.

- `./osctl backup` stops the stack briefly and verifies a local PostgreSQL cluster archive. Save the printed backup ID. This excludes files in object storage.
- `./osctl rollback` switches to the previous release using current records only when migration histories match.
- `./osctl restore "$BACKUP_ID" --confirm` replaces the current database with the selected snapshot and its matching release. Later writes will be absent. Restore the corresponding object versions separately. Test this on an isolated host before relying on it.

Check `./osctl doctor`, sign in and read representative files. Previous volumes and local archives consume disk until you remove them. Check volume IDs in `state.json` and verify off-host recovery before retiring any copy. If the host crashed with an `.operation` lock, check for running jobs and reconcile the active containers against `state.json` before removing the stale lock.
