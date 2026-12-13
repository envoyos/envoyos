# Database

Server packages use PostgreSQL for application records, job state and authorization. Runtime queries use a restricted database account. Schema changes use the migration account.

## Change a table

Start the local stack with `pnpm dev`. Edit the owning package's Drizzle schema, then run these commands from the repository root.

```sh
pnpm db:status --local
pnpm db:generate --name add_index
pnpm db:rehearse
```

Review the generated SQL before applying it. For a development fixture, use `pnpm db:generate:fixtures --name add_index` instead of the main generator.

## Where to make changes

[Database.ts](src/Database.ts) provides a scoped PostgreSQL pool and Drizzle transactions. [DatabaseConfig.ts](src/DatabaseConfig.ts) reads the runtime credentials. [The migration runner](src/migrations/Runner.ts) checks schema compatibility before the server accepts work.

Keep generated SQL in [the server migration history](../../apps/server/drizzle). Fixture tables have a [separate history](../../apps/server/drizzle-fixtures). Run `pnpm test:database` at the repository root to exercise the schema in Docker.

## Check the result

Check the rehearsal output for the expected migration. If startup reports a schema mismatch, compare the database status with the migration history for that build before retrying.

See [database changes](../../docs/platform/database.md) and the [behavior checks](../../apps/server/test/database/Records.test.ts).
