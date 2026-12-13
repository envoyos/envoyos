# Recovery

A recovery point combines PostgreSQL history, object bytes and the configuration required to restore an installation. Keep the decryption key and trusted verification key available away from the source host.

## Inspect a recovery point

Set up the recovery environment in the [runbook](../../docs/operations/recovery.md). From the repository root, list the points and set `POINT` to the identifier you want to inspect.

```sh
pnpm recovery doctor
pnpm recovery points
pnpm recovery inspect "$POINT"
pnpm recovery plan "$POINT"
```

Review the plan for missing archive or object coverage before starting a rehearsal.

## Where to make changes

[Backup.ts](src/Backup.ts) pairs an object snapshot with a database recovery position. [RecoveryPoint.ts](src/RecoveryPoint.ts) distinguishes a complete point from a partial copy. [Verification.ts](src/Verification.ts) checks remote bytes and inventory coverage.

Use an isolated target for a [restore rehearsal](../../apps/server/test/database/RecoveryRestore.test.ts). A database archive alone cannot recover object contents.

## Check the result

Run the rehearsal against a fresh, isolated project. Verify that a restored application can open a known object and that outbound work stays paused. Keep the drill report with the point identifier.

See [the recovery runbook](../../docs/operations/recovery.md) and the [behavior checks](../../apps/server/test/database/RecoveryObjects.test.ts).
