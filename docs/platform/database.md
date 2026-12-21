# Manage PostgreSQL and schema changes

Use the runtime role for application traffic. Run migrations separately with the migrator credentials. For host loss, [use the recovery guide](../operations/recovery.md).

## Run locally

This beta starts with one Core migration, `20261221152519_baseline`. A database or backup with an earlier Core journal requires its matching build. Keep that installation and its backups together. Use a fresh project with empty database and object storage volumes for this build. Never edit the journal to bypass the reset. The engine, fixtures and installed apps keep separate migration histories.

Run `pnpm dev`. Compose verifies database roles and runs a one-shot migrator before the API starts. Keep `.env.dev.local` with its volume. Repeated starts preserve existing credentials and rows.

| Command                                    | Purpose                                                     |
| ------------------------------------------ | ----------------------------------------------------------- |
| `pnpm db:status --local`                   | List applied and pending migrations without writes.         |
| `pnpm db:generate --name feature`          | Generate application SQL and a snapshot for review.         |
| `pnpm db:generate:fixtures --name example` | Generate a change for local fixtures.                       |
| `pnpm db:migrate --local --fixtures`       | Apply pending application and fixture migrations.           |
| `pnpm db:check --local`                    | Check that the target has the expected history.             |
| `pnpm test:database`                       | Test transactions in a disposable Docker project.           |
| `pnpm db:rehearse`                         | Rehearse a backfill and compare clean and upgraded schemas. |

`--local` reads the development credentials from `.env.dev.local`. Without it, provide `DATABASE_MIGRATION_URL` through the environment. Use the migrator login. Fixture migrations run only with `--fixtures` or `FIXTURES=true`. The runner reads `MIGRATIONS_DIRECTORY` and `FIXTURE_MIGRATIONS_DIRECTORY`, which default to `apps/server/drizzle` and `apps/server/drizzle-fixtures` relative to the working directory. The server image sets both to absolute paths.

## Ownership

PostgreSQL 19 starts with separate workspace and engine databases. Each managed installation adds a dedicated database and two restricted logins. See [installed app ownership](../operations/applications.md). Privileged provisioning installs vector and pg_trgm in `workspace`. The migrator cannot create them, so a migration stops with `Missing PostgreSQL extension vector. Run provisioning first.` until provisioning has run. The `migrator` role owns application schemas. The API uses `runtime` with explicit object grants. The engine has its own login and database, both named `engine`. The [workflow engine](../execution/engine.md) manages its own tables and connection pool.

Register module schema files explicitly in [drizzle.config.ts](../../drizzle.config.ts). Use a stable schema identifier independent of the display name and hostname. Review generated SQL and add schema usage, table grants and any sequence privileges to the migration. Grant each table on its own, never `ON ALL TABLES` or default privileges, and add the same privileges to [the grant matrix](../../apps/server/test/fixtures/Grants.ts). A table without an entry fails the database tests. Audit tables (`events.audit`, `core.identity_audit`, `core.installation_history`, `workflows.history`, `telemetry.notes`) are append-only for the runtime. Cascades run as the table owner, so a child removed only by cascade needs no `DELETE`. A `FOR UPDATE` or `FOR SHARE` lock needs `UPDATE` on at least one column of every locked table, including joined tables without `of`. Disabling a module preserves its rows. A shared runtime role trusts first-party code and cannot isolate malicious extensions.

The server constructs one `@envoyos/database` Layer. Use `yield* Database`, Drizzle relational queries and typed builders. Register relational tables in the database relation map for `db.query`. Pass the transaction handle to every participating write. The current adapter can rank by vector distance but cannot decode binary vector columns reliably. Select IDs or computed distances.

Type ID columns with the brands in `@envoyos/sdk/Identifiers` through `.$type<...>()`, so one kind of ID cannot pass for another. A column that holds only the singleton owner's ID is an `OwnerId`. A column that holds the owner or a guest is a `PrincipalId`, and an `OwnerId` is assignable to it. Workflow run and schedule principals are `Principal` from `@envoyos/protocol/Identity`: a `PrincipalId` or `system`. Turn a principal into an `OwnerId` with `ownerOf` from `@envoyos/identity/passkeys/Owner`, which checks it against the enrolled owner row. Behind `OwnerSession`, read the owner with `currentOwner` from the server's `platform/http/Call.ts`.

## Keep transactions short

Never hold a transaction, row lock or advisory lock while a remote call or CPU-heavy step runs. Split such an operation into three steps:

1. Read and decide in a short transaction. Authorize, lock, reserve or claim, and return the revision, generation or lease you read.
2. Do the work with no transaction: storage, provider HTTP, email, SMS, Telegram, search, AI, webhooks, Argon2, sharp or a large vault seal.
3. Write in a second short transaction, conditional on the value you read, such as `WHERE id = $id AND revision = $read`. Zero rows updated means another writer won. Undo the remote effect if needed and report a conflict.

`outside` in [Isolation.ts](../../core/database/src/Isolation.ts) enforces the rule. Each provider entry point dies with `TransactionHeld` and the operation name, such as `storage.put`, when the calling fiber holds an open transaction of the runtime pool. The defect marks a bug at the call site, so fix the caller instead of catching it. Wrap any new remote or CPU-heavy entry point the same way.

## Migration checks

Drizzle Kit generates SQL. The native Effect PostgreSQL migrator executes it and maintains `metadata.migrations`. Local examples have a separate `fixture_migrations` journal. Drizzle records the name, source hash, generation timestamp and application time. EnvoyOS verifies the target database and role, checks the applied history and takes a transaction-scoped advisory lock before running the migrator.

If a transactional migration fails, PostgreSQL rolls back the pending batch and journal writes. Check status and correct the unapplied change before retrying. For divergent history, restore the original files from the matching release and inspect the target. Never edit a journal to force a match.

Run nontransactional operations separately. For a concurrent index, inspect its definition and validity in `pg_indexes` and `pg_index` after interruption. Reuse a matching valid index. Remove an invalid candidate only after confirming its identity, then retry the concurrent build and verify validity before advancing the release.

## Server settings

Supply `DATABASE_URL` with the runtime login. Private Compose mounts separate credentials for migration and runtime. With a mounted password file, `DATABASE_HOST`, `DATABASE_PORT` and `DATABASE_NAME` locate the server instead of the URL. Migrations and the startup check refuse a database with another name than `DATABASE_NAME`. The web process checks the exact migration history before listening. An older binary with a shorter history will refuse startup even after an additive change. Prepare a rollback build with the current migration files and verify its readers first.

| Variable                     | Default                           |
| ---------------------------- | --------------------------------- |
| `DATABASE_POOL_MAX`          | 8 connections, allowed range 1–64 |
| `DATABASE_ACQUIRE_TIMEOUT`   | `5 seconds`                       |
| `DATABASE_STATEMENT_TIMEOUT` | `15 seconds`                      |
| `DATABASE_IDLE_TIMEOUT`      | `60 seconds`                      |
| `DATABASE_HOST`              | `postgres`                        |
| `DATABASE_PORT`              | `5432`                            |
| `DATABASE_NAME`              | `workspace`                       |

Use Effect durations such as `250 millis` or `5 seconds`. Budget the pool limit per process, including overlapping releases. Reserve one connection for migrations, headroom for maintenance and recovery, and a separate engine budget before enabling workers. Inspect `pg_stat_activity` and acquisition delays before raising limits.

The runtime pool also sets `idle_in_transaction_session_timeout` to 30 seconds. PostgreSQL ends a session that waits that long inside a transaction, so a transaction stuck behind a hung call releases its locks.

Migration and offline recovery commands allow 10 seconds for connection and checkout, 60 seconds for idle connections, 30 seconds for locks and five minutes per statement.

Readiness performs a database read with a one-second deadline. It returns 503 when the database is blocked or unavailable. Liveness stays independent. A later successful read restores readiness.

## Retention

The scheduler runs one retention pass every hour. It reads the owner's `retention` setting, prunes each registered target in batches of 500 rows for at most 20 seconds per target and records the result in `core.retention_runs`. A target that fails records its error tag and leaves the other targets running. `platform_retention_deleted_total` counts deleted rows per `target`, and `platform_retention_incomplete` counts the targets that failed or hit their budget in the last pass. Run `pnpm retention run --dry-run` to count what a pass would delete without deleting anything. A dry run holds its row locks until each target finishes, so use it from the operator shell only.

The owner sets the windows in days. `GET /system/retention` reads them with the last pass, and `POST /system/retention` changes them with the last observed revision and a fresh sign-in.

| Category    | What it covers                                                                                                                                                           | Default | Range                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | --------------------- |
| `activity`  | Event and delivery history: events with their deliveries, attempts, receipts and publications, webhook and notification history, integration executions, MCP invocations | 30      | 7 to 365              |
| `runs`      | Workflow, automation and agent runs                                                                                                                                      | 90      | 7 to 730              |
| `usage`     | AI usage records and their daily rollups                                                                                                                                 | 400     | 62 to 3650            |
| `incidents` | Resolved incidents                                                                                                                                                       | 180     | 30 to 3650            |
| `audit`     | `core.identity_audit`, `core.installation_history` and `events.audit`                                                                                                    | 730     | 365 to 3650, or never |
| `files`     | Deleted files: their bytes are freed after the window and their rows purged 7 days later                                                                                 | 7       | 1 to 90               |

`usage` keeps at least 62 days, longer than any budget period. Budget checks read the daily rollups in `ai.usage_days`, so pruning `ai.requests` never changes a balance. `audit` keeps at least 365 days. The runtime has no `DELETE` on audit tables. It calls `core.prune_audit`, which refuses a cut inside 365 days by the database's clock. Changing that floor takes a migration.

An event stays while any delivery is unfinished or completed inside the window, and while an automation run still names it. A finished automation run follows `runs`, then its event goes on a later pass. When an event goes, its publish key stops deduplicating.

Storage targets that remove provider objects are described in [reclaim storage](storage.md#reclaim-storage). Such a target declares `StorageProvider` beside `Database` in its `Prune` type. It selects in one short transaction, calls the provider with none open and rechecks its rows in a second transaction. Its registry row sets `remote: true`, so a dry run skips it.

Fixed windows are protocol and security lifetimes the owner cannot change. Each is a registry row whose category is a window in milliseconds, and the API lists them read-only.

| Target                                                   | Window             |
| -------------------------------------------------------- | ------------------ |
| `core.idempotency`                                       | 7 days             |
| Expired credentials, codes, challenges and sessions      | 1 day after expiry |
| `notifications.telegram_updates`                         | 2 days             |
| Workflow step content                                    | 30 days            |
| `storage.uploads` cleaned, `storage.moves` closed        | 30 and 30 days     |
| Expired temporary files and uploads, and the quota check | Every pass         |
| Native reservations left pending by a crashed write      | 1 hour             |
| Knowledge configurations beyond the two newest per index | Every pass         |

To add a growing table:

1. Export a prune from its owning package with the `Prune` type in `@envoyos/database/Retention`. It deletes at most `limit` rows whose clock is older than `before` in one short transaction, takes them in clock order with `FOR UPDATE SKIP LOCKED`, lets cascades remove children and never calls a provider. Keep the table's safety rule: never delete pending or in-flight work, or a row another live row still needs.
2. Index the clock column, filtered by the deletable states when the table also holds live rows.
3. Grant the runtime `DELETE` on the table, and record it in the grant matrix.
4. Add one row to `apps/server/src/modules/retention/Targets.ts` with a stable `name`, the category or fixed window and the prune.
5. Cover the safety rule in `apps/server/test/database/Retention.test.ts`.

## Retry a local write

Send `POST /alpha/items` or `POST /beta/items` to the central API with a UUID `id`, a nonblank `message` up to 256 characters and an `Idempotency-Key` header. Use a random UUID for each new key. Use an authorized bearer token or an [owner app session and CSRF proof](identity.md). These endpoints persist test records. Keep private content out of them.

The database enforces uniqueness across principal, application, operation and key digest. A transaction commits the item and result reference together. Retries check authority again and return the same ID. A key lives for 7 days. After that the same key starts a new write, and retention deletes the old record. External operations need durable dispatch in Phase 08.

Both conflicts return 409 with a `reason` in the body:

- `KeyReused`: the key was sent within its 7 days with a different payload.
- `Duplicate`: the write itself hit an existing record, such as an item ID already in use under another key.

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
node --conditions=workspace-source scripts/bin.ts rehearse-upgrade
```

The command starts a disposable PostgreSQL container with no external network or host mounts. It uses the image in `infrastructure/compose.yaml`. The [example migration](../../scripts/database/upgrade/ItemMigration.ts) stays outside the application migration history.

The first batch commits three rows through ID 9. The next session disconnects at ID 18 before it commits. After PostgreSQL restarts, expect `Restored cursor and converted rows 9|3`. A writer adds ID 5 behind the cursor. The rehearsal checks both readers, resumes the backfill, and verifies all eight values. It compares schema dumps for the upgraded and clean databases. Success ends with `Clean and upgraded schema dumps match.`
