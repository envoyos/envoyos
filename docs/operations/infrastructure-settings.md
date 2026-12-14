# Infrastructure settings

## Portable Compose

Use the installation root `.env` for these host settings. Run `envoyos config example --full` to list available host and branding keys. Keep credentials and server policy in `env/infrastructure.env`. The CLI sends only public branding and the storage origin to the web edge.

| Setting               | Default | Effect                                                                                                                                               |
| --------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OS_LOG_MAX_SIZE_MB`  | 10      | Rotate each core container's local log at 1–1024 MiB.                                                                                                |
| `OS_LOG_MAX_FILES`    | 3       | Retain 1–100 files per container, including the active log.                                                                                          |
| `OS_VALKEY_MEMORY_MB` | 128     | Set a 32–16384 MiB container limit when `OS_VALKEY=true`. Valkey uses half for keys, rounded down to whole MiB, and evicts least recently used keys. |

The two log limits multiply. Defaults allow roughly 30 MiB per container. They do not control provider retention or independently deployed applications. Keep enough RAM for PostgreSQL, workers and the host when enlarging Valkey.

Run `envoyos config validate`, then `envoyos config plan`. Apply with `envoyos config apply` during a maintenance window. Docker may recreate containers, including PostgreSQL, to change log settings. The server checks its own runtime settings at startup. Run `envoyos doctor` to check the configured Home host. Choose `OS_HOME_SUBDOMAIN=home` before the first deploy if you need the apex for another site. The CLI keeps the passkey hostname fixed afterward.

## Scheduled PostgreSQL protection

These controls apply to the [pgBackRest recipe](postgres-backup.md). The portable CLI's cold snapshots and independent Restic jobs have separate lifecycles.

After installing the scheduler, generate a crontab on the UTC source host. Replace `workspace` with the actual Compose project. Review the output and merge it into the operator's crontab. Replace previous entries to avoid running both schedules.

```sh
COMPOSE_PROJECT=workspace BACKUP_TIME_UTC=01:00 BACKUP_FULL_WEEKDAY=0 \
  /usr/local/sbin/workspace-pg-schedule crontab
```

The defaults above schedule one full backup on Sunday and differentials on the other six days. Use 24-hour `HH:MM` and a weekday from 0 (Sunday) to 6 (Saturday). Checks and verification run one and four hours later. Monitor job failures, including overlap when long-running backups hold the lock. Review the separate [joint checkpoint schedule](recovery.md) when moving the database window.

On the **administrative host**, preview expiration with a day count from 7 to 3650. An unset or empty value retains the repository policy, normally 30 days. Longer retention costs more storage. A shorter window can invalidate older recovery points.

```sh
export BACKUP_RETENTION_DAYS=45
docker compose -f infrastructure/backup/postgres/retention.yaml run --rm expire
```

Follow the [expiration review](postgres-backup.md) before running with `--no-dry-run`. Keep the same settings for both commands. The writer never expires backups automatically.
