# Install and update EnvoyOS

**Beta reset.** The new baseline requires an empty PostgreSQL cluster. Beta.2 and earlier installations cannot upgrade in place. Preserve any data you need before starting a fresh installation. Keep the previous deployment and its secrets separate.

Use a Linux AMD64 or ARM64 host with Docker Engine, Compose v2 and tar. Run host commands under one private account with Docker access. Keep PostgreSQL, Valkey and the Docker daemon private. For existing installations, skip initialization and go to [configuration](#configure-the-installation) or [updates](#updates-and-apps).

## First install

For managed HTTPS or a private trial without DNS, [install with curl](quick-install.md). Owner setup requires private proof by default. `--browser-setup` lets anyone claim a new installation during the first 10 minutes, so use it only on a private network.

Follow the [first installation checklist](setup.md) for both methods. For Dokploy, use the [signed Compose template](dokploy.md). For a standalone VPS, verify the CLI below and run these commands in an empty private directory. Replace the example domain with yours. Omit `--home-subdomain` to use the apex.

```sh
envoyos install --domain example.org --home-subdomain --routing explicit
# Configure DNS and the HTTPS proxy before continuing.
envoyos setup
envoyos bootstrap
```

Omit all flags for guided routing, storage and backup choices. Set your username and password at Home and save your recovery codes, then download and verify an encrypted kit from Console → Backups. Keep the file on another device. Keep the passphrase separately. The kit includes host configuration, credentials, state and branding. Preserve signed release files, database archives and external objects separately. Make a fresh kit after installation or app changes.

### Review settings before deployment

[Verify the download](publishing.md#verify-the-first-download) with curl and OpenSSL 3. Add `$HOME/.local/bin` to your PATH. The CLI runs without Node or Bun. From an empty private directory, run the setup wizard.

```sh
mkdir -m 700 "$HOME/envoyos"
cd "$HOME/envoyos"
envoyos init
```

For automation, replace the wizard with `envoyos init --non-interactive --domain example.org --valkey`. Use [Console Settings](domains.md) for domain changes. A new Home needs new passkeys. Use `--port` to change the loopback port from 8080. The signed CLI defaults to its own channel. A development build needs explicit `--feed` and `--key` arguments.

Configure optional providers, local storage transfers and cache under [Services](managed-providers.md) in Console.

Review the generated settings. Preserve the generated secrets. Run all host commands from this directory.

```sh
envoyos config validate
envoyos deploy
envoyos doctor
envoyos app list
```

Deploy installs the current signed release for the selected channel. Route Home, api, console, share and mcp through your TLS proxy to the host loopback port. Route each [Console-managed app](applications.md) to the same edge. Only apps managed separately through the CLI need their own upstream and loopback port. Preserve the Host header and streaming. [Enroll the owner](setup.md#verify-and-enroll) from Home or Console. Only protected setup needs `envoyos bootstrap`.

## Automatic backups

Both installation paths back up the whole PostgreSQL cluster, including managed apps, at first start and daily at 21:00 UTC. A change to the kit generation also triggers a snapshot. Restic encrypts local archives. They share the host's failure risk.

1. In Console → Services, add a separate S3 or R2 backup bucket with its own credentials. Grant read, write, list and delete access. EnvoyOS copies complete snapshots into `recovery/` and checks the remote repository before reporting success. Each check lists every pack and reads one thirtieth of them, a different part each day, so every pack is read within 30 days. A damaged remote pack can go unnoticed for up to 30 days. This uses bandwidth and may incur download charges.
2. In Console → Backups, download an encrypted recovery kit. Open the downloaded file there to confirm it works. Keep it off the server and store the passphrase separately. Save a new kit after changing settings, keys, apps or versions. Keep earlier kits for older recovery points.
3. Choose **Back up now**, then **Test recovery**. Check the snapshot, matching kit, object copies, off-site copy and isolated restore separately. Save the full snapshot ID if you also keep a copy of the local archive volume. Follow the [lost-host checklist](host-recovery.md).

Backups include local objects and product files. For Console-managed storage the backup service receives encrypted storage credentials separately from the server vault. A separate reader with read and list access is optional. For environment-managed external files, supply `BACKUP_OBJECT_ENDPOINT` (HTTPS origin), `BACKUP_OBJECT_BUCKET`, `BACKUP_OBJECT_ACCESS_KEY_ID`, `BACKUP_OBJECT_SECRET_ACCESS_KEY` and optionally `BACKUP_OBJECT_REGION` (default `auto`). Keep the reader separate from the repository writer.

The backup service keeps archived files on its staging volume between runs. Each backup fetches only files that are new or changed, four at a time, and hashes them as they arrive. Files no longer in the catalogue leave the cache after the next successful copy. Allow staging space for one copy of all files.

Advanced installations can instead write directly to an HTTPS `BACKUP_ENDPOINT` with `BACKUP_BUCKET`, `BACKUP_ACCESS_KEY_ID` and `BACKUP_SECRET_ACCESS_KEY`. That repository uses the `postgres` prefix. Use the terminal recovery path for this layout. Keep the default local archive for Console-managed replication.

Leave at least 256 MiB of memory available for the preflight check. Allow space for two staging copies, WAL growth and the archive. Preflight checks leave `BACKUP_RESERVE_MB` free (default 1024 MiB). Local archives also have a 32768 MiB budget (`BACKUP_MAX_MB`). Concurrent writes can still use free space. A full destination stops new backups. Add space or change destinations before trying again.

After a successful drill of the latest complete snapshot with a matching saved kit, the job prunes the repository to the newest 14 snapshots from the last 30 days. It protects the latest and previous verified IDs. Off-site retention follows the configured number of days and keeps at least the two newest snapshots. Pruning requires a verified copy of the rehearsed point and a matching saved kit. A failed off-site copy retries after 1, 2, 4, 8 and 16 hours, then daily. You can also retry it in Console. The scheduler checks every minute but opens the storage credentials only when a backup or an off-site copy is due. A changed snapshot or changed storage settings make the copy due again. The cold rollback archive separately keeps the newest verified copy and up to one predecessor within 30 days and 32 GiB combined. A selected restore source stays protected.

```sh
envoyos archive now
envoyos archive list
envoyos archive check
envoyos archive drill
```

Each backup verifies the PostgreSQL manifest and checks the repository. The check command reads all data in the local repository. The first successful backup and weekly drills restore a temporary copy, start PostgreSQL with a private socket and check Core, engine and managed app tables. Console → Backups shows reports and database size and connection counts at backup time. Failed scheduled jobs retry hourly. The drill also verifies file hashes, key fingerprints, the app catalog and database permissions. Test passkeys, replacement storage and workers in a separate blank-host rehearsal.

Keep the cold backup procedure below for CLI rollback. Its local tar archive is unencrypted. Protect it separately. The restore command takes a cold backup ID, not a Restic snapshot ID.

### Recover an encrypted CLI archive

For a Console kit, follow [replacement host recovery](replacement-host.md). The steps below use a terminal kit. Use [application recovery points](application-recovery.md) for one managed app. For a complete replacement host, keep the encrypted kit, its matching **full** snapshot ID from `envoyos archive list` and the signed CLI version together. A local archive also needs an off-host copy of the Docker volume named after the project in `state/installation.json` with the suffix `_archive`. Copy it between backup jobs. The copy must contain `repository/config` and the rest of that repository.

1. Stop the original installation, its scheduled service, independent apps and remote workers. If it cannot be reached, isolate it from clients and providers so it cannot resume work. Keep public routes disconnected. Pass `--fenced` to confirm this. It cannot shut down another host.
2. Use a blank host of the same architecture and the verified CLI matching the kit. Run the following in a new empty directory. Enter the kit passphrase at the prompt. For S3 or R2, omit `--archive`. The kit must contain working backup credentials.

```sh
envoyos recover --kit ../kit.age --snapshot "$SNAPSHOT" --archive ../archive --fenced
```

The CLI verifies the versioned release signature before using its maintenance image to decrypt the kit offline. For a private release, pass `--manifest ../beta.json --key ../publisher.pem` using a trusted public key. The CLI downloads and verifies the installer. Keep its URL and the pinned images available.

Recovery refuses an existing installation or matching Docker project. It restores into a fresh volume, verifies the PostgreSQL backup manifest, tests the logins and leaves the stack stopped. If it fails, keep the reported volume for review and retry on a clean target. The earlier installation and its rollback volumes stay separate.

3. The CLI restores covered files to a fresh local volume. Recover anything outside the inventory separately. Run `envoyos recover-owner` to set and verify new credentials in isolation. This revokes copied access and clears managed provider settings. Review actions that might already have reached providers.
4. Run `envoyos start`, then `envoyos doctor`. Verify sign-in, generate recovery codes and check file reads. Reconnect providers and repair apps individually. Review scheduled jobs, workers and routes before allowing traffic. Save a new kit and test a fresh backup.

To rehearse locally from the source tree, use `sh scripts/test/RecoverKit.sh "$MAINTENANCE_IMAGE"` with a digest-pinned maintenance image, Docker Compose, Node, jq, OpenSSL and Expect. The test uses two temporary projects and a local archive. Append `objects` to run the HTTPS S3 test with SeaweedFS and Caddy instead.

## Configure the installation

For normal changes, use [Settings in Console](managed-providers.md). The host refuses deployment edits that would be hidden by Console overrides. For advanced deployment inputs, use one setting per line. Quote values containing `#`. Keys must be unique across loaded files. Keep host settings in `.env`. Add [provider variables](../platform/infrastructure.md) there or in `env/infrastructure.env`. The host reads these files without shell expansion.

```dotenv
# .env
OS_NAME="My workspace"
OS_ACCENT="#6366F1"
OS_ICON=/branding/icon.png
```

Use `HOME_`, `AUTH_`, `CONSOLE_`, or `SHARE_` for overrides. Set `NAME` for the display name, `SEO_TITLE`, `SEO_DESCRIPTION` and `SEO_IMAGE` for link previews, and `ICON`, `LOGO` and `LOGO_DARK` for artwork. For example, `AUTH_TITLE` sets the sign-in heading and `AUTH_PASSKEY_NAME` sets the passkey label. Use HTTPS image URLs without credentials, queries or fragments, or local files up to 8 MiB. Home handles sign-in at `/auth`. Use `AUTH_` settings for the account screen. Keep the web image available during recovery.

Use Console for AI connections, model profiles, role assignments, budgets and storage quotas.

Put local images in `branding/` under the installation directory. Use regular files readable by the containers. The CLI hashes local artwork to version its URLs. For manual Compose installs, change `OS_ASSET_REVISION` on both server and web and recreate both containers after replacing images. Browsers can reuse versioned PNGs for one day. Unversioned images revalidate on each visit. Set up DNS and TLS for any new hostname before applying. Keep credentials out of this directory and all branding fields.

```sh
envoyos config example --full
envoyos config example --app home
envoyos config validate
envoyos config plan
envoyos config apply
envoyos doctor
```

The example lists host and public identity keys. Validation checks the host and branding files. Verify provider connections in Console after startup. The plan shows changed keys without their values. Apply can restart services. It saves the last healthy environment in private `state/installation.json` for maintenance and recovery. Never edit or share generated state. A failed restart attempts to reuse the last healthy settings. Keep copies of replaced images and back up files before changing storage providers. Applying configuration does not move stored objects.

## Updates and apps

Schedule this command every minute under the installation account with envoyos and Docker on its PATH.

```sh
cd "$HOME/envoyos" && envoyos service --once
```

Each run processes a pending Console request or checks the feed when six hours have elapsed. It reconciles apps only after it starts, updates, restores or restarts Core. A stopped server skips that reconcile but not update checks. A failed scheduled check also waits six hours before retrying. Console shows the last result under Updates and lets you request an earlier check. The server has no Docker socket. It signs each Console request with `secrets/control_key`, which `init` and `recover` create. The host removes a request without a valid signature and logs one line. A new key only invalidates a request in flight. Pause the schedule for manual maintenance. A continuous `envoyos service` process needs restarting after an upgrade to load the new CLI.

```sh
envoyos update check
envoyos update plan
envoyos update apply "$VERSION"
envoyos doctor
envoyos app list
```

In Console, open **Updates**. Check the signed revision and migration count. Choose **Review update** or [schedule an update](host-health.md#schedule-the-platform-update). If the signed build changes, check again and review the new build. Console shows the current step while Core is reachable. Reload after downtime to see the result.

For the CLI, use the exact version from the plan without a leading v. Apply stops writes, archives PostgreSQL, restores into a fresh volume, migrates the copy and waits for healthy services. Allow downtime for the full copy. A failed migration or startup attempts to restart the previous stack and keeps the unused volume for 7 days so you can review it. Keep the archive until the update succeeds. Verify public routes and sign-in after every change.

Use [Console → Applications](applications.md#install-from-console) for signed apps. The agent has administrative access through the local Docker socket. Save a fresh kit and snapshot after app changes. Review the publisher, grants, DNS and TLS for each app.

To opt into automatic maintenance, set `OS_UPDATE_MODE=auto` in `.env` and run `envoyos config apply`. Leave it at `notify` if downtime requires approval. Automatic mode tries each version once. After a failure it skips that version until you run `envoyos update apply`. Use `OS_UPDATE_CHANNEL` to select `stable`, `rc` or `beta`. Switching feeds cannot downgrade an installation. Run `envoyos config apply` after changing channels. Wait until the target channel has a newer version. Update the CLI separately with `envoyos upgrade` for stable curl installs, `brew upgrade envoyos` for Homebrew or a verified versioned download for previews.

## Recovery

Pause scheduled checks and apply notify mode before recovery. Back up each independent app separately. Keep a private encrypted off-host copy of the installation directory including its secrets, backups and signed releases. Back up object storage separately with versioning. Never share this directory or commit it.

- `envoyos backup` stops the stack briefly and verifies a local PostgreSQL cluster archive. Save the printed backup ID. This excludes files in object storage.
- Choose **Review rollback** in **Updates** or run `envoyos rollback`. Cancel any scheduled update first. Rollback keeps current records and requires identical migration histories and compatible apps. Automatic updates skip the version you rolled back. The host tags the previous Core images locally until the next update attempt. Avoid pruning unused images during that time.
- `envoyos restore "$BACKUP_ID" --confirm` replaces the current database with the selected snapshot and its matching release. Later writes will be absent. Restore the corresponding object versions separately. Test this on an isolated host before relying on it.

Check `envoyos doctor`, sign in and read representative files.

Each update and restore moves PostgreSQL to a fresh volume. `state.json` names the current and previous volumes, and EnvoyOS never removes those two. A volume that drops out of `state.json` is recorded in `state/retired-volumes.json`. `envoyos service` removes it after the next successful backup, or after 7 days if no backup completes. A volume from a failed update or restore always stays 7 days so you can inspect it. Docker refuses to remove a volume that a container still uses. The error is printed and the volume stays on record.

```sh
envoyos volumes list
envoyos volumes prune
```

`list` shows each Core database volume with its slot or retirement and its size. `prune` removes the volumes the rule allows now and prints each one.

After an interrupted Core update, restore or rollback, the next `envoyos service` run reclaims the dead process lock and restarts the release and volume in `state.json`. The lock records each owner's process start time, so a reused process ID does not hold it. If a command still reports "Host is busy" and no other `envoyos` command is running, run `envoyos unlock --force`. It prints what the lock held and removes it. It skips the interrupted migration. Check **Updates** and review the logs before retrying. If startup still fails, verify the recorded images and volume before attempting recovery.

## Separate landing page

For a new portable or [manual Compose installation](release.md#private-runtime), set `OS_HOME_SUBDOMAIN=home` on both server and edge before enrollment. Keep `OS_DOMAIN=example.org`. Route Home and `/auth` to `home.example.org`. The API, Console and Share stay on sibling hosts. The default remains the apex. Use a runtime that accepts the home subdomain in independent apps. Keep the original host for existing passkeys.
