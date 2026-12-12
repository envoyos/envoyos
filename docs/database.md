# EnvoyOS database

## Upgrade a schema while old clients still run

1. Record the current migration IDs and a baseline for row counts and values. Check which releases can run against each planned schema.
2. Add a nullable column in a reviewed migration. Keep the old column and its constraints.
3. Deploy readers that fall back to the old value. Write both representations in the same transaction. Retire every writer that only updates the old column before you start the backfill.
4. Run one backfill worker. Lock a bounded batch of rows in primary key order after the saved cursor. Convert missing values and advance the cursor in the same transaction. After an interruption, resume at the last committed cursor.
5. Check the full table for missing or mismatched values, including rows behind the cursor. Reconcile row counts against concurrent writes. Test both readers before you enforce the new constraint.
6. Keep both columns current through the rollback window. Roll back only to a release that can read the current schema and keep both values current. If no such release exists, stop writes and repair forward.
7. Once the rollback window closes, retire readers and writers that require the old column. Remove its constraints before new writers omit it. Drop the old column in a separate migration.

### Rehearse an interrupted backfill

Run this command at the repository root with Docker and Compose available.

```sh
node --conditions=envoyos-source scripts/bin.ts rehearse-upgrade
```

The command starts a disposable PostgreSQL container with no external network or host mounts. It uses the image in `infrastructure/compose.yaml`. The [example migration](../scripts/database/upgrade/ItemMigration.ts) stays outside the application migration history.

The first batch commits three rows through ID 9. The next session disconnects at ID 18 before it commits. After PostgreSQL restarts, expect `Restored cursor and converted rows 9|3`. A writer adds ID 5 behind the cursor. The rehearsal checks both readers, resumes the backfill, and verifies all eight values. It compares schema dumps for the upgraded and clean databases. Success ends with `Clean and upgraded schema dumps match.`
