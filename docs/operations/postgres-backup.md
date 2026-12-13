# Back up PostgreSQL

A physical backup covers `workspace`, `engine` and their roles. Keep the backup image digest and CPU architecture with the recovery bundle. Restore on a compatible machine.

The backup image pairs pgBackRest 2.60.1 with the same PostgreSQL 19 and pgvector image as the installation. Leave other applications' clusters untouched. For a restore that includes files and credentials, [prepare a joint checkpoint](recovery.md).

## Enable the archive

1. Create a dedicated bucket or prefix in an independent account. Enable versioning and provider-enforced retention for previous versions. Keep an offline recovery path for overwritten repository metadata. Give the backup identity list, read and write access within its prefix. Withhold deletion of protected copies and changes to retention policy. Give the restore identity read and list access. Keep the cleanup identity on a separate administrative machine.
2. Copy [repository.example.conf](../../infrastructure/backup/postgres/repository.example.conf) outside the checkout. Supply the S3 host without a scheme, region, bucket, unique cluster prefix, credentials and a random archive cipher passphrase. Encrypt each role's file with SOPS. Keep the passphrase separately recoverable offline. Use the same passphrase and prefix for all three roles. Verify cloud permissions with disposable backups first.
3. Decrypt the writer configuration to `/run/personal-os/pgbackrest-writer.conf`. Restrict the parent directory and let container UID 999 read the file. Set `PGBACKREST_WRITER_FILE` to change the host path. Restore the file before each host restart. Never mount these credentials into the application server.
4. Build `docker build -t workspace-postgres:backup infrastructure/backup/postgres` on the release builder. Preserve a verified copy and set `POSTGRES_BACKUP_IMAGE` to its immutable digest. Use [the backup recipe](../../infrastructure/compose.backup.yaml) in the existing Personal OS project with the same PostgreSQL volume. This recipe includes the recovery operator. Configure [telemetry](monitoring.md) separately. For plain Compose, append `-f infrastructure/backup/postgres.yaml` to the base and runtime files. Plan for a PostgreSQL restart.
5. Initialize immediately. The archiver retries until the stanza exists. Run these commands with the matching Compose project and files.

```sh
docker compose exec -T -u postgres postgres workspace-backup init
docker compose exec -T -u postgres postgres workspace-backup full
docker compose exec -T -u postgres postgres workspace-backup check
docker compose exec -T -u postgres postgres workspace-backup status
```

Keep the previous backup until a restore passes. If the writer cannot finish a backup, inspect the failed request before granting any permission. Avoid rules that delete arbitrary current objects by age. They can break a differential backup chain.

## Choose the database destination

Use a dedicated pgBackRest configuration for each role. Keep the cipher settings in every file.

- S3 uses the example configuration with your bucket's regional endpoint.
- R2 uses the S3 driver with `repo1-s3-endpoint=<account>.r2.cloudflarestorage.com`, `repo1-s3-region=auto` and `repo1-s3-uri-style=path`.
- For a local or network filesystem, set `repo1-type=posix`, remove the `repo1-s3-*` lines and set `repo1-path` to the archive mount. Mount it read-write on the PostgreSQL writer and retention job and read-only on the restore job. Keep it outside the database volume.

## Schedule and monitor

Install [schedule](../../infrastructure/backup/postgres/schedule) as `/usr/local/sbin/workspace-pg-schedule` with mode 0755. Set the exact project label in the [crontab example](../../infrastructure/backup/postgres/crontab). Merge the entries into the Docker operator's crontab on a UTC host. The scheduler selects one running PostgreSQL container and refuses overlapping jobs.

| UTC                           | Action                                     |
| ----------------------------- | ------------------------------------------ |
| Sunday 01:00                  | Full backup                                |
| Monday through Saturday 01:00 | Differential backup                        |
| Daily 02:00                   | Check repository and archive a new segment |
| Daily 05:00                   | Verify backup and archive contents         |

Test the schedule with `COMPOSE_PROJECT=your-project /usr/local/sbin/workspace-pg-schedule check`. Route failed jobs to the external monitor. Verification reads remote data. Measure bandwidth and move it to a separate machine if needed. The archive uses a single process and low-level zstd compression. Monitor disk pressure during the first full backup.

The `postgres` container runs `workspace-backup` as the `postgres` user. Use `info` for the full pgBackRest inventory and `status` for a bounded JSON report. A missing or mismatched repository, a newer archive failure, an archive age of at least 15 minutes, a backup age of at least 26 hours or 1 GiB or less free disk marks the report unhealthy. Failed counts are cumulative. Check `healthy` even when the command succeeds. PostgreSQL forces a segment switch after five minutes of low activity. A completely idle cluster can report a stale archive. Run `check` to prove the path.

If uploads fail, PostgreSQL retains unarchived WAL locally. Check disk, the repository quota, credentials and connectivity. Restore access before space runs out. Never remove files from `pg_wal`. Run `check` and `verify`, confirm the pending count drains and inspect the latest remote WAL segment. A broken chain requires a new full backup and drill. Retain older recoverable points.

## Select a point

Use the signed joint checkpoint for normal recovery. For a database-only drill, `workspace-backup checkpoint` selects the current UTC time. It also accepts an earlier timestamp such as `2026-12-12T15:26:17.060351Z`. It selects a completed backup from an earlier second on the same timeline. It forces a commit after the target, switches WAL, reads the boundary segment back and checks every required segment name for gaps. The returned LSN and WAL identify that later evidence. Use `targetTime` for the restore. Only a successful replay proves the entire chain.

## Restore without the source host

Use a fresh Compose project on an isolated machine. Supply the verified backup image digest, a read-only `/run/personal-os/pgbackrest-reader.conf` and the fields from the selected point. Change the file path with `PGBACKREST_READER_FILE`. Confirm the point matches the correct repository, release, timeline and file inventory.

```sh
export BACKUP_ID=$(jq -er .backupId point.json)
export RECOVERY_TIME=$(jq -er .targetTime point.json)
export RECOVERY_TIMELINE=$(jq -er .timeline point.json)

docker compose -p workspace-inspect -f infrastructure/backup/restore/compose.yaml up -d --wait postgres
docker compose -p workspace-inspect -f infrastructure/backup/restore/compose.yaml exec -u postgres postgres psql -d workspace
```

Here `point.json` contains only the database fields from the authenticated point. The restore job refuses an existing data directory. It reads the repository, replays WAL, verifies that both databases accept queries and stops. The inspection server starts without the reader secret or network access. It exposes a local socket and sets `workspace.isolated_restore=on`. After a failed attempt use a fresh project and inspect the failed logs first. Restart an existing inspection server with `start postgres` to avoid rerunning the one-shot restore.

For an isolated reconciliation client, include `-f infrastructure/backup/restore/operator.yaml` after the restore file. Only clients attached to the internal `recovery` network can reach `postgres:5432`. Do not enable public routing or workers here. Use the [recovery procedure](recovery.md) to reconcile access and external effects.

## Retention

The [configuration](../../infrastructure/backup/postgres/pgbackrest.conf) requests 30 days of history. [pgBackRest retention rules](https://pgbackrest.org/configuration.html#section-repository/option-repo-retention-full-type) keep an older full backup and the required WAL when necessary. Allow extra space for the weekly interval. Automatic expiration is disabled for the writer.

On the administrative machine mount `/run/personal-os/pgbackrest-retention.conf` or set `PGBACKREST_RETENTION_FILE`. Preview expiration with `docker compose -f infrastructure/backup/postgres/retention.yaml run --rm expire`. Check every proposed removal against retained joint points and the last successful restore. Only after approval append `--no-dry-run` to that command. Confirm the oldest remaining point still restores. Object lock can delay actual cleanup.

## Test locally

From the repository root run `sh infrastructure/backup/postgres/rehearse.sh` with Docker Compose, OpenSSL, jq and a local `research/scratchpad` directory. The drill creates unique disposable projects with private SeaweedFS and HTTPS. It takes encrypted full and differential backups, interrupts the archive, checks that protection goes unhealthy and recovers, then restores both databases between known commits. It checks pgvector, isolation and original rows before removing the fixtures. This drill uses only generated credentials. Repeat on a separate staging host with the selected provider before relying on its permissions and retention.
