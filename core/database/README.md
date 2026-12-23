# @envoyos/database

Private. The PostgreSQL layer every Core package and the server build on: the pool and Drizzle service, transactions, shared column types, the migration runner, the background scheduler and its wake-ups. Server only.

## Database roles

- `runtime` runs every query the server makes. It holds only the privileges the migrations grant it.
- `migrator` owns the schema. It applies migrations and runs offline recovery (`Database.offline`).

The server never migrates. The `migrate` Compose job runs `apps/server/bundle/Migrate.js` before it starts. At startup the server calls `checkSchema` and refuses to run on pending or divergent history.

## Modules

- [Database.ts](src/Database.ts): the `Database` service (`Database.layer` for `runtime`, `Database.offline` for `migrator`), `CurrentTransaction` and `withTransaction`. Inside an open transaction, `withTransaction` nests as a savepoint.
- [DatabaseConfig.ts](src/DatabaseConfig.ts): credentials and pool limits. `runtime` reads `RUNTIME_PASSWORD_FILE` or `DATABASE_URL`, and `migrator` reads `MIGRATOR_PASSWORD_FILE` or `DATABASE_MIGRATION_URL`. A password file wins and is combined with `DATABASE_HOST`, `DATABASE_PORT` and `DATABASE_NAME`. Pools use `DATABASE_POOL_MAX`, `DATABASE_ACQUIRE_TIMEOUT`, `DATABASE_STATEMENT_TIMEOUT` and `DATABASE_IDLE_TIMEOUT`.
- [Columns.ts](src/Columns.ts): `generatedId`, `epochMillis`, `durationMillis`, `byteCount`, `microdollars`, and the `oneOf` and `inLiterals` CHECK helpers. Use them instead of local column aliases.
- [migrations/Runner.ts](src/migrations/Runner.ts) and [migrations/Command.ts](src/migrations/Command.ts): `runMigrations`, `checkSchema` and the `database migrate|status|check` CLI.
- [Scheduler.ts](src/Scheduler.ts) and [Wakeups.ts](src/Wakeups.ts): one coordinator for every durable background task, and the one LISTEN connection on the `envoyos_work` channel. A wake-up only shortens a sleep. Each task still finds its work with a query.
- [Strikes.ts](src/Strikes.ts): sets aside a row that fails pass after pass, so it cannot stall its batch.
- [Isolation.ts](src/Isolation.ts): `outside(operation)` dies with `TransactionHeld` if the fiber holds a transaction.
- [Retention.ts](src/Retention.ts): the `Prune` and `Purge` contracts each package's retention and app purge functions implement.
- [Capabilities.ts](src/Capabilities.ts), [TraceContext.ts](src/TraceContext.ts) and [DatabaseError.ts](src/DatabaseError.ts): capability blocks, trace IDs carried across durable handoffs, and log-safe failure reasons.
- [schema/](src/schema): the `core` schema object and the shared idempotency, retention-run and capability-block tables.

## Rules

- Keep transactions short. Never call storage, a provider, email, search or AI, and never run Argon2 or sharp, inside one. Read and decide in one transaction, do the work, then write conditionally in a second. Wrap remote entry points in `outside`.
- A new queue table needs a wake trigger that sends NOTIFY on `envoyos_work`. Without one, new rows wait until the scheduler's idle ceiling (`SCHEDULER_IDLE_MAX_MS`, 5 minutes by default). Prefer statement-level triggers that fire only on real changes.

## Change the schema

Drizzle reads the schema files listed in [drizzle.config.ts](../../drizzle.config.ts) and writes migrations to [apps/server/drizzle](../../apps/server/drizzle). Run these from the repository root:

```sh
pnpm db:generate --name add-run-index
pnpm db:generate --custom --name run-wake-trigger
pnpm db:migrate --local
```

The first command generates SQL from your Drizzle schema change. Drizzle does not manage functions, triggers, grants or seed rows. Write those by hand in their own migration from the second command, and start the file with a comment saying why. A new table needs its `GRANT ... TO runtime` there too, and an entry in [Grants.ts](../../apps/server/test/fixtures/Grants.ts).

Each journal starts with one `baseline` migration: the SQL drizzle-kit generates from the whole schema, followed by the hand-written SQL in [apps/server/drizzle-handwritten](../../apps/server/drizzle-handwritten). While EnvoyOS is in beta, squash the later migrations into a new baseline before a release:

```sh
pnpm db:baseline
```

First fold each later hand-written migration into `core.sql` or `fixtures.sql` there, keeping only the latest definition of each object. The command then regenerates both journals from the schema, migrates one fresh database with the history committed at `HEAD` (or `--from <ref>`) and another with the new baseline, and fails unless their dumps match, privileges and seed rows included. Column order may differ. It needs Docker and writes the dumps and their diff to `.envoyos/baseline`. A squashed baseline cannot upgrade an existing database, so reset it.

The runner applies all pending ordinary migrations in one transaction. A migration whose first line is `-- envoyos:no-transaction` runs alone, outside a transaction, one statement at a time, with no statement timeout. Use it for `CREATE INDEX CONCURRENTLY`. It is recorded only after its last statement, so write each statement to survive a rerun.

`pnpm db:migrate --local` applies pending migrations to the `pnpm dev` database. `pnpm db:status --local` and `pnpm db:check --local` read its history. Fixture tables have their own history in [apps/server/drizzle-fixtures](../../apps/server/drizzle-fixtures): use `pnpm db:generate:fixtures` and add `--fixtures` to the database commands.

## Test

The schema tests need Docker. Each test file gets a fresh database cloned from a migrated template.

```sh
pnpm test:database apps/server/test/database/Records.test.ts apps/server/test/database/Migrations.test.ts
```

[Records.test.ts](../../apps/server/test/database/Records.test.ts) checks the runtime's grants on every table, CHECK constraints and foreign key indexes. [Migrations.test.ts](../../apps/server/test/database/Migrations.test.ts) covers no-transaction migrations.
