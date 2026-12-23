# @envoyos/recovery

Core's side of backup and restore. It reads the backup receipts the host writes, and it isolates a restored cluster until the owner has re-enrolled and reviewed its pending work. It does not take backups: [backup.sh](../../infrastructure/maintenance/backup.sh) does that with restic and `pg_basebackup`, and the host keeps the archive manifest in [ArchiveCatalogue.ts](../../apps/host/src/ArchiveCatalogue.ts).

## Backup evidence

[External.ts](src/External.ts): `externalReports` reads bounded receipts from a read-only mount. Each value reads as absent (-1), failing (0), fresh (1) or stale (2). Only timestamps, counts and numeric verdicts reach the owner API. [RecoveryConfig.ts](src/RecoveryConfig.ts) reads `BACKUP_REPORTS` (the repository names, none by default), `BACKUP_REPORT_DIR` (default `/run/backup-reports`) and whether `ARCHIVE_ACCESS_KEY_ID` is set.

## Restored clusters

A restored instance moves through the phases `sealed`, `quarantined`, `restored` and `released`, stored in `recovery.isolation` ([Schema.ts](src/Schema.ts)).

- [restore/Isolation.ts](src/restore/Isolation.ts): `admit` runs at server startup. An isolated or unreleased cluster refuses every role except `recovery`, and `recovery` starts only on an isolated cluster in the `restored` phase. `release` needs an enrolled owner and the expected count of held workflows. Promotion then needs a restart without the isolated PostgreSQL setting.
- [restore/Quarantine.ts](src/restore/Quarantine.ts): `quarantine` runs once per sealed point. It revokes restored access, fences outbound work and clears pending upload targets so clients resend their parts. `inspect` reports what is held without secrets or message bodies. `reviewConnection` restores one reviewed credential. `reconcile` matches provider evidence to one submission, and only a confirmed absence allows a resend.
- [restore/Authority.ts](src/restore/Authority.ts): `revokeRestoredAccess` removes grants that may have been revoked after the checkpoint and suspends every share. The owner principal stays, but must enroll again.
- [restore/Delivery.ts](src/restore/Delivery.ts): `holdDeliveries` freezes unfinished work, including calls that may have reached a provider after the backup.
- [RecoveryPoint.ts](src/RecoveryPoint.ts): `RecoveryError`.

The server's [recovery module](../../apps/server/src/modules/recovery) serves owner status, raises the recovery alert and holds `replaceOwner`, which [RecoverOwner.ts](../../apps/server/src/RecoverOwner.ts) runs on a managed replacement host.

## Tests

```sh
pnpm vitest run apps/server/test/unit/ExternalRecovery.test.ts
pnpm test:database apps/server/test/database/RecoveryRestore.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker. The package has no tests of its own.

## Used by

Only `apps/server`: [Runtime.ts](../../apps/server/src/Runtime.ts), [main.ts](../../apps/server/src/main.ts), the recovery module, the [infrastructure check](../../apps/server/src/modules/workspace/Infrastructure.ts), the overview and the terminal.
