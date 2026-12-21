# Recover after losing a host

For the CLI or Dokploy installation, use the [lost-host checklist](host-recovery.md). For a separately managed joint checkpoint, start at [Restore for real](#restore-for-real). Keep the database and object archives independent of the original host.

A signed joint checkpoint ties a PostgreSQL restore time to a verified encrypted file inventory and configuration bundle. The inventory is a header plus encrypted segments of 10,000 files, so its size has no practical limit. A capture copies only files the archive ledger has not recorded, then spot checks part of the archive. See [object backup](object-backup.md). It records the timeline, archived segment, LSN, image digest, migration, revision and key identifier. A later database backup can reference files missing from the archive.

## Report external PostgreSQL backups

If a separate job protects the database, set `BACKUP_REPORTS=core,tide` on the API. List only the repositories you run. Each name starts with a lowercase letter and accepts lowercase letters, digits and hyphens up to 32 characters. Mount each report directory read-only at `/run/backup-reports/<name>`. Override the parent directory with `BACKUP_REPORT_DIR`. Leave `BACKUP_REPORTS` unset to use the built-in checkpoint view alone.

Have a trusted job atomically replace three files in each directory. Keep each file under 1 KiB and readable by the API user. Use this JSON shape with Unix milliseconds, a boolean result and the full lowercase SHA-256 snapshot ID.

```json
{ "at": 1797265551000, "ok": true, "snapshot": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" }
```

- Write `snapshot.json` after the remote upload. A failed attempt can report an empty snapshot ID.
- Write `check.json` after the repository check. A check for a different snapshot is stale. Both snapshot and check expire after 26 hours.
- Write `restore.json` after restoring onto an isolated host, verifying the files, starting PostgreSQL and querying the expected databases. Transfer the result through an operator-controlled channel. It expires after eight days. Console labels a drill for an earlier snapshot.

Report failures too. Console shows missing, failed and stale observations separately. The API reads operator attestations and exposes only timestamps, verdicts and whether the drill matches the current snapshot. It has no report upload endpoint. Never mount database files, archive credentials or backup keys with the reports. A successful database drill leaves object recovery untested.

## Prepare off-site recovery

1. Follow [PostgreSQL protection](postgres-backup.md) for pgBackRest and the separate archive reader, writer and retention policies. Protect both EnvoyOS databases as one physical cluster. Do not attach another application's PostgreSQL volume.
2. Follow [object protection](object-backup.md) for the independent object bucket. Put only live locations in `/run/envoyos/storage`. Materialize the dedicated writer configuration at `/run/envoyos/backup-storage`. Follow [the host guide](host.md#restore-optional-inputs-on-boot) to restore encrypted writer inputs on every boot. Keep restore and retention credentials off the VPS.
3. Protect `recovery/checkpoints/` in the archive bucket. The writer stores encrypted kits under `age/`, signed staging records under `pending/` and signed restore points under `json/`. Require conditional creation, immutable retention and independent recovery credentials. Allow the reader to list `json/` and read kits and points.
4. On a trusted machine, generate an age identity with `age-keygen -o identity`. Store it offline and set `RECOVERY_RECIPIENT` to the public output of `age-keygen -y identity`. Give each rotation a distinct `RECOVERY_KEY_ID`. Keep old identities until all dependent points expire.
5. Generate a separate Ed25519 signing key with `openssl genpkey -algorithm ed25519 -out recovery-signing`. Export its public key with `openssl pkey -in recovery-signing -pubout -out recovery-public`. Preserve a trusted public copy outside the archive. Mount both files under `/run/envoyos` for the writer. Restrict the directory and grant only the operator UID 1000 access. The server needs neither key.
6. Set `RECOVERY_KIT` to a private directory containing copies of `postgres_password`, `runtime_password`, `engine_password`, `migrator_password`, `valkey_password` and `vault`. Include the matching encrypted configuration, runbooks, host topology, Home hostname, DNS records, tunnel and routing configuration, image references and migration instructions. Back up public branding files separately. Use flat regular files up to 1 MiB each. Exclude signing keys, offline identities and retention credentials. Keep keys to decrypt SOPS, registry access, DNS recovery codes, provider recovery codes and the archive cipher passphrase independently available.
7. Keep the Git revision and verified server, backup, recovery and proxy images outside the VPS. Preserve the target CPU architecture. Build the recovery image from the exact production image on the release builder.

```sh
docker build --build-arg IMAGE="$IMAGE" \
  -f infrastructure/backup/Dockerfile -t workspace-recovery:local infrastructure/backup
```

Set `RECOVERY_IMAGE` to its verified registry digest. Keep the production release digest in `IMAGE`, set `WEB_IMAGE` to the matching web digest and bake the server revision into the recovery image. Use [the backup recipe](../../infrastructure/compose.backup.yaml) with the same project name and volume. It includes storage and Valkey. For a custom stack, use the absolute path of your own recipe in `COMPOSE_FILE` in the [runtime configuration](release.md#private-runtime). Put any [telemetry overlay](monitoring.md) last in its include list. Validate the full list together. For example, use this command for Axiom.

```sh
docker compose -f infrastructure/compose.yaml \
  -f infrastructure/compose.runtime.yaml \
  -f infrastructure/portable/valkey.yaml \
  -f infrastructure/storage/remote.yaml \
  -f infrastructure/backup/postgres.yaml \
  -f infrastructure/backup/recovery.yaml \
  -f infrastructure/telemetry/axiom.yaml config --quiet
```

Use either the preset or your custom recipe. Combining both defines services twice.

## Choose the object archive

Use a `recovery` entry in the job's storage file, or omit that entry and set `BACKUP_PROVIDER` on the recovery jobs. This selects storage for objects, manifests and configuration kits. Give pgBackRest separate credentials for the database archive.

- For `r2` or `s3`, use the [storage settings](../platform/storage.md) with the `BACKUP_` prefix. Use separate credentials and an independent bucket. Only capture and restore need live storage settings.
- For `filesystem`, set `BACKUP_DIRECTORY` to an existing absolute directory on a private, encrypted POSIX mount. Give the writer permission to create files and hard links. Mount the directory read-only for verification and restore. Payloads use hashed filenames. Kits and signed records use the checkpoint ID. To keep evidence on a separate mount, set `RECOVERY_REPOSITORY` to its absolute path. Protect the mount with independent snapshots and retention. A local disk alone cannot survive host loss.

Compose and the drill accept optional raw environment files. Set `BACKUP_ENV_FILE` for the writer and `RESTORE_ENV_FILE` for the reader. They default to `/run/envoyos/backup.env` and `/run/envoyos/restore.env`. Use one unquoted assignment per line. Keep archive credentials out of the server environment. The stock profile uses remote storage. For local jobs, mount the archive in each job and set the directory to its container path.

New checkpoints include every application object under the primary location's `products/` prefix, including app media. Allow listing and reading this prefix. The writer compares keys, sizes, modification times and ETags across the checkpoint. Pause product writes and retry if the listing changes. This check cannot detect a reference whose object was already missing before capture. Older checkpoints cover managed files only.

Keep `product-content/` for the lifetime of every referencing checkpoint. Recovery verifies SHA-256 and byte length before restoring, then checks the replacement bytes and media type. A conflicting destination stops the restore. Keep replacement buckets isolated and empty before the first run.

## Run and monitor backups

From the source checkout, set `COMPOSE_PROJECT` to the running project name (`workspace` by default). The scheduled writer uses the existing database and a one-shot backup container. Set `RECOVERY_IMAGE`, `RECOVERY_KIT`, `RECOVERY_RECIPIENT` and `RECOVERY_KEY_ID` in `/run/envoyos/backup.env`. If `/run/envoyos/compose.env` supplies `IMAGE`, omit it from `backup.env`. A stale shell value overrides the current server digest. Otherwise set `IMAGE` in `backup.env` and update it with every upgrade. The default writer does not require `WEB_IMAGE`. For custom mounts or networks, set `BACKUP_COMPOSE` to the absolute path of a complete recipe with the `postgres` and `backup` services.

The [checks schedule](../../infrastructure/backup/checks/crontab) sources `/run/envoyos/backup.env` as shell input on the primary. Use a trusted, root-owned file with unquoted, shell-safe literal assignments. Include `COMPOSE_PROJECT=workspace` or the actual project name. The writer container also receives these assignments. Keep web credentials and unrelated secrets out of this file. Initialize the stanza and complete a full backup before the first checkpoint.

```sh
sh infrastructure/backup/checks/operator.sh observe
pnpm backup create
```

The writer stages files under a temporary pin. It obtains a matching archive fence, checks WAL continuity, signs the joint manifest and reads the signature back. Only the final JSON file is a restore candidate. A failed copy leaves the earlier verified point intact. An interrupted job can leave a pending row. Confirm that its process has exited before marking it unusable with `backup abandon <id>` in the writer container.

Install the [database schedule](../../infrastructure/backup/postgres/crontab) and only the appropriate lines from the [checks schedule](../../infrastructure/backup/checks/crontab) on each host. Use UTC and monitor cron failures independently. Run a fresh checkpoint before a risky migration. Confirm a new backup after a release or key rotation.

The initial goals are 15 minutes of database history loss and 24 hours for files. Retain at least 30 days while measuring WAL growth, object churn and the longest restore. Never expire the last verified base, dependency chain, object generation or key. Never expire objects in the recovery bucket: the archive ledger assumes every recorded key stays. The proposed two-hour outage target requires a production-sized rehearsal.

Use `pnpm backup status`, `list`, `inspect <id>`, `storage` and `retention` with the runtime database environment. The system owner can query `/system/recovery/status`, `/system/recovery/points` and `/system/recovery/points/:id`. The API exposes no restore commands. Negative measurements mean unknown. Archive age and the latest completed joint checkpoint have separate clocks.

## Rehearse on another machine

Use a private disposable filesystem for `DRILL_DIRECTORY`. Set `RECOVERY_PUBLIC_FILE`, `RECOVERY_IDENTITY_FILE`, `RESTORE_STORAGE_FILE` and `PGBACKREST_READER_FILE` to absolute paths. Supply read-only archive credentials and verified image references. Restore storage must map original location IDs to **isolated replacement buckets**. Keep the primary inaccessible. Provide a restricted recovery identity to the verifier or run the drill with the operator present.

```sh
sh infrastructure/backup/checks/operator.sh verify
pnpm recovery rehearse "$POINT" > drill.json
```

The scheduled verifier chooses the latest signed point if no ID is supplied. A rehearsal recreates both databases in fresh volumes, verifies configuration and objects, fences stale access, then removes the disposable cluster. It never promotes the installation. It leaves the replacement buckets under the verifier's retention policy. Record both failed and successful JSON reports over a trusted administrative channel by running `sh infrastructure/backup/checks/operator.sh record < drill.json` on the source. Protect the report transfer. The default schedules do not grant the verifier a login to the primary.

Record the actual outage and any unresolved actions during a separate human rehearsal. The drill reports elapsed time and the age of the selected joint point at start. The most recent independently archived WAL can be newer. Repeat after database upgrades, key rotation and storage layout changes.

## Restore for real

1. Fence the old host and all runners. Disable public routes and outgoing delivery. Preserve the original volumes. Keep the owner terminal private and disable command tracing. Choose an empty recovery project. Use the matching web digest for `WEB_IMAGE` and the original apex for `DOMAIN`. Restore `OS_HOME_SUBDOMAIN=home` if Home ran on a subdomain. Keep it unset for an apex deployment. Use the same verified image versions as the selected point.
2. Run the offline commands from a matching checkout with age, Node and dependencies available. A recovery image can also run the same commands without pnpm. Locate the point and matching keys using the independent repository. Check the signature and all bytes before cutover.

```sh
export STORAGE_FILE="$RESTORE_STORAGE_FILE"
pnpm recovery points
pnpm recovery doctor
pnpm recovery plan "$POINT"
pnpm recovery inspect "$POINT"
pnpm backup verify "$POINT"
pnpm recovery unpack "$POINT" "$UNPACKED_KIT"
```

3. Use a new directory for the kit. Give the restored services access only to their individual files. Set `BACKUP_ID`, `RECOVERY_TIME` and `RECOVERY_TIMELINE` to the exact signed values. Preserve all six fractional digits. Confirm that the target is a fresh volume.

```sh
recovery_compose() {
  docker compose -p workspace-isolated \
    -f infrastructure/backup/restore/compose.yaml \
    -f infrastructure/backup/restore/operator.yaml \
    -f infrastructure/backup/restore/enrollment.yaml "$@"
}
recovery_compose up -d --wait postgres
recovery_compose run --rm --no-deps -T operator recovery prepare "$POINT"
recovery_compose run --rm --no-deps -T operator recovery report
```

4. Keep the cluster isolated if preparation fails. A retry can resume after quarantine without reissuing old credentials. Follow [account and workflow review](quarantine.md). Use `recovery review <connection-id>` for one approved account. For a held workflow use `recovery reconcile <run-id> --key <submission-key> --outcome accepted --receipt-file <private-path>` inside the operator. Supply only the decision evidence file through a read-only mount. Use `absent` only with proof. Unknown results stay held.
5. Open the temporary owner enrollment route. Route only the owner's private browser to the original Home URL (`https://example.com/auth?setup` or `https://home.example.com/auth?setup`) through a trusted local TLS proxy forwarding to loopback port 18080. Preserve the Host header. Do not change public DNS. The private edge serves Home at `/auth` and forwards the recovery setup status and enrollment and login requests.

```sh
recovery_compose up -d --no-deps enrollment enrollment_proxy
recovery_compose exec enrollment node apps/server/bundle/Bootstrap.js
```

6. Set a new owner username and password. Store the new recovery codes offline. Sign in again with a clean browser session. Confirm `ownerEnrolled` and the remaining held workflow count in the report. Stop enrollment. Release closes offline review. Held work stays fenced.

```sh
recovery_compose stop enrollment_proxy enrollment
recovery_compose run --rm --no-deps -T operator recovery release "$POINT" --acknowledge-held "$HELD"
```

7. After confirming the released point, remove the persistent replay boundary with `recovery_compose exec -u postgres postgres psql -d workspace -c 'ALTER DATABASE workspace RESET workspace.restored_from'`. Stop the inspection cluster. Keep its recovered volume. Never attach it to two running clusters. Mount it as the EnvoyOS PostgreSQL volume of a new private project. Restore credentials, a new cache, the recovery storage locations and the verified release. Remove the inspection-only PostgreSQL settings. Initialize a separate archive prefix and start a new full backup. Verify normal startup, owner sign-in, file hashes and one reviewed workflow before reconnecting DNS, proxies, tunnels and trusted machines. Keep the previous recovery chain until the new backup has passed a restore.

## Recover one application

Use a fresh isolated restore for this drill. The original host can stay offline.
A cold host snapshot covers PostgreSQL only. For files, use the joint checkpoint with its independent object copies, encrypted kit and application release locks. Finish or abort any pending app deployments before taking the checkpoint.

Set `RECOVERY_APPLICATION=journal` when running the rehearsal to include extraction before cleanup. Set `ENVOYOS_CLI` if the executable is outside your path. For a manual check, run this after `recovery prepare` and before enrollment.

```sh
envoyos app recover journal --source "$(recovery_compose ps -q postgres)"
```

Preparation checks the archived release digests, restores file bytes and revokes app credentials. Extraction requires a network-disabled PostgreSQL container or a private internal bridge with no other clients. It copies the application's public schema into a fresh database under the migration role. It compares row hashes as the runtime user and checks that the installation registry and file counts remain unchanged. Save the JSON report with the drill evidence. The copy stays closed to connections. This command never switches the live database.

After a full restore, review the publisher, release and grants before redeploying each quarantined app with fresh credentials. Keep external apps and outbound workers stopped until review is complete.

If a checkpoint remains pending after its signed manifest was published, run `backup resume "$POINT"` in the backup operator. It validates the stored signature, original checkpoint and database fence. If publication never completed, take a new checkpoint.
