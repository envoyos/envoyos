# Lost-host checklist

For a fresh CLI or Dokploy installation on this beta. Keep the same architecture and signed version. Take a new kit and snapshot after a beta reset.

For a portable Console kit, use the [replacement host wizard](replacement-host.md). It restores files to a new local volume and verifies a new owner login privately. The original password, passkeys and sessions stop working. You must reconnect services and repair apps individually.

## Before losing the host

1. [Set up encrypted backups](installation.md#automatic-backups). Prefer a separate S3-compatible bucket. Restic shares unchanged blocks between snapshots. A local Docker volume alone will disappear with its disk.
2. Save the encrypted kit off-host. Store its passphrase separately. Keep the signed version, installer, publisher key and images available. Keep Dokploy’s Compose project, environment and independent app directories too.
3. After changing apps, settings, keys or releases, save another kit and take a snapshot. On the CLI run `envoyos kit`, `envoyos archive now`, `envoyos archive check` and `envoyos archive drill`. Record the full verified ID from `envoyos archive list`. Keep the previous verified set until the new one passes. Snapshot tags describe coverage. `database` has no product inventory. `objects` includes a bucket inventory. `incomplete` cannot pass a drill. An inventory alone does not prove a successful restore.
4. Check Console → Backups. The time since the last complete snapshot bounds the changes you might lose. An earlier drill proves only that older snapshot. The duration excludes host setup, application startup and writing replacement files. The Inbox reports a failed check and its recovery once per incident.

## After losing the host

1. Disconnect public routes, workers, scheduled updates and the old host. Prevent it from returning as a second writer. Block outbound delivery during rehearsals. Preserve the original archive.
2. Restore a matching kit and snapshot on an empty target using the [CLI](installation.md#recover-an-encrypted-cli-archive) or [Dokploy](dokploy.md#recover-into-an-empty-project). Stop on a mismatch. Save diagnostics and use another empty target for a retry.
3. For Dokploy, finish the private enrollment and file checks in its guide. For terminal recovery on a portable host, run `envoyos recover-owner`. Review any pending messages, external actions and credentials. Starting Core resumes platform jobs.
4. Start Core privately. Verify owner sign-in, revoked access, database records and file bytes. Start one app at a time in Console. Check pending jobs against provider receipts before enabling delivery. Reconnect routes and workers last. Repeat the backup and drill on the new host.

## Restore the files

Both replacement paths restore covered files locally. Only use the following procedure to publish a separately staged copy to a new bucket.

The encrypted manifest ties the cluster identifier, timeline and WAL position to the kit generation, key fingerprints, app releases, restore generations and file checksums. The backup checks active managed blobs in primary storage and lists local product files and `primary/products/` when an external reader is configured. A missing managed blob, changed inventory or unmatched reader leaves coverage incomplete. A listing cannot discover a product file already missing before the first inventory. Keep separate backups for other prefixes, providers and versions. **No product inventory** means product files were never listed.

Recovery verifies the bytes in private staging before starting PostgreSQL on an isolated socket. It leaves services stopped. If the original files are intact, [verify them](managed-providers.md#verify-restored-files). To rebuild them, choose a different empty bucket. In a private operator shell export `RESTORE_OBJECT_ENDPOINT`, `RESTORE_OBJECT_BUCKET`, `RESTORE_OBJECT_ACCESS_KEY_ID`, `RESTORE_OBJECT_SECRET_ACCESS_KEY` and optionally `RESTORE_OBJECT_REGION`. Grant list, read and create rights. Keep these values out of the installation files.

```sh
envoyos archive restore-files
```

On Dokploy run the equivalent command from the recovered project.

```sh
docker compose run --rm -T --no-deps \
  -e RESTORE_OBJECT_ENDPOINT -e RESTORE_OBJECT_BUCKET -e RESTORE_OBJECT_REGION \
  -e RESTORE_OBJECT_ACCESS_KEY_ID -e RESTORE_OBJECT_SECRET_ACCESS_KEY \
  backup backup publish-files
```

The job refuses an occupied bucket, creates keys conditionally and reads them back to verify SHA-256. If it stops midway, preserve the partial bucket and retry with another empty one. Close the private shell after verification.

Publishing does not switch the running provider. Check CORS, keys and access policies separately. For environment-managed storage, change the storage and backup reader settings together before starting with the new configuration. For Console-managed R2, the saved provider pins the original bucket. Use the replacement as an isolated verification copy or restore the verified contents to the original destination while writers remain stopped. Never let a rehearsal send to production providers.
