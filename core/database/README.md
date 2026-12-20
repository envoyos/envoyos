# Database

Server packages use PostgreSQL for application records, job state and authorization. Runtime queries use a restricted database account. Schema changes use the migration account.

## Choose a column

Use [Columns](src/Columns.ts) for shared units. For example, `id: generatedId<RunId>()` lets PostgreSQL allocate a UUID and gives the column the table's branded ID type. Use `uuid().primaryKey().$type<RunId>()` when the caller owns the ID. Brand a foreign key the same way: `run: uuid().notNull().references(() => runs.id).$type<RunId>()`. Write `expiresAt: epochMillis("expires_at").notNull()` for an absolute deadline and `elapsed: durationMillis()` for a nullable interval. Use `byteCount()` for sizes and `microdollars()` for AI charges. These numeric columns require safe integers. Keep SQL timestamps, revision counters and foreign keys explicit.

## Change a table

Start the local stack with `pnpm dev`. Edit the owning package's Drizzle schema, then run these commands from the repository root.

```sh
pnpm db:status --local
pnpm db:generate --name add_index
pnpm db:rehearse
```

Review the generated SQL before applying it. For a development fixture, use `pnpm db:generate:fixtures --name add_index` instead of the main generator.

## Where to make changes

[Database.ts](src/Database.ts) provides a scoped PostgreSQL pool and Drizzle transactions. [DatabaseConfig.ts](src/DatabaseConfig.ts) reads credentials for each role. The runtime uses `RUNTIME_PASSWORD_FILE` or `DATABASE_URL`. Migrations and offline recovery use `MIGRATOR_PASSWORD_FILE` or `DATABASE_MIGRATION_URL`. A configured file takes precedence. An unreadable file fails startup for that role. [The migration runner](src/migrations/Runner.ts) checks schema compatibility before the server accepts work.

Keep generated SQL in [the server migration history](../../apps/server/drizzle). Fixture tables have a [separate history](../../apps/server/drizzle-fixtures). Run `pnpm test:database` at the repository root to exercise the schema in Docker.

## Keep transactions short

Never call storage, a provider, email, search or AI, and never run Argon2 or sharp, while a transaction is open. Read and decide in one short transaction, do the work, then write conditionally in a second. Provider entry points wrap their work in `outside` from [Isolation.ts](src/Isolation.ts), which dies with `TransactionHeld` inside a transaction. See [keep transactions short](../../docs/platform/database.md#keep-transactions-short).

## Wake the scheduler

The scheduler sleeps until a task's next due time or a NOTIFY on `envoyos_work`. Any new queue table needs a wake trigger in the migration history. Without one, new rows wait up to `SCHEDULER_IDLE_MAX_MS` (5 minutes by default). Prefer statement-level triggers, so a batch write sends one NOTIFY, and fire only on real changes, so a task's own writes do not wake it again.

## Check the result

Check the rehearsal output for the expected migration. If startup reports a schema mismatch, compare the database status with the migration history for that build before retrying.

See [database changes](../../docs/platform/database.md) and the [behavior checks](../../apps/server/test/database/Records.test.ts).
