/**
 * Serialized Drizzle migrations and checks for divergent history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { type MigrationMeta, readMigrationFiles } from "drizzle-orm/migrator"
import { getMigrationsToRun } from "drizzle-orm/migrator.utils"
import { Data, Effect } from "effect"
import type { SqlError } from "effect/sql"

import { databaseName, migrationsConfig } from "../DatabaseConfig.ts"
import { databaseReason } from "../DatabaseError.ts"

/**
 * A migration failure safe to display to the operator.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class MigrationError extends Data.TaggedError("MigrationError")<{
  readonly message: string
}> {}

type Mode = "migrate" | "check" | "status"

type Query = <A extends object = Record<string, unknown>>(
  text: string,
  params?: ReadonlyArray<unknown>
) => Effect.Effect<ReadonlyArray<A>, SqlError.SqlError>

interface Journal {
  readonly migrationsFolder: string
  readonly migrationsSchema: string
  readonly migrationsTable: string
}

// Provisioning creates these as a superuser. The migrator usually cannot, so the runner only checks.
const extensions = ["vector", "pg_trgm"]

const journals = Effect.gen(function*() {
  const { application, examples } = yield* migrationsConfig

  return {
    application: {
      migrationsFolder: application,
      migrationsSchema: "metadata",
      migrationsTable: "migrations"
    },
    examples: {
      migrationsFolder: examples,
      migrationsSchema: "metadata",
      migrationsTable: "fixture_migrations"
    }
  }
})

const quote = (identifier: string) => "\"" + identifier.replaceAll("\"", "\"\"") + "\""

const inspect = Effect.fnUntraced(function*(query: Query, config: Journal) {
  const localMigrations = yield* Effect.try({
    try: () => readMigrationFiles(config),
    catch: () => new MigrationError({ message: "Cannot read " + config.migrationsFolder })
  })
  if (!localMigrations.length) {
    return yield* new MigrationError({ message: "No migrations in " + config.migrationsFolder })
  }

  const name = config.migrationsSchema + "." + config.migrationsTable
  const [journal] = yield* query<{ present: boolean }>("SELECT to_regclass($1) IS NOT NULL AS present", [name])
  const dbMigrations = journal.present
    ? yield* query<{ id: number; hash: string; created_at: string; name: string | null }>(
      "SELECT id, hash, created_at::text, name FROM " + quote(config.migrationsSchema) + "." +
        quote(config.migrationsTable) + " ORDER BY id"
    )
    : []

  // Drizzle matches names alone. Reject edits, reordering and missing history before it runs.
  for (const [index, row] of dbMigrations.entries()) {
    const expected = localMigrations[index]
    if (
      !expected || row.name !== expected.name || row.hash !== expected.hash ||
      row.created_at !== String(expected.folderMillis)
    ) {
      return yield* new MigrationError({ message: "Divergent " + name + " history at position " + (index + 1) })
    }
  }

  return {
    applied: localMigrations.slice(0, dbMigrations.length),
    pending: getMigrationsToRun({ localMigrations, dbMigrations: [...dbMigrations] })
  }
})

// Every runner takes this lock, so competing runners apply each pending migration once.
const migrationLock = "hashtextextended('workspace.migrations', 0)"

const noTransaction = "-- envoyos:no-transaction"

const outsideTransaction = (migration: MigrationMeta) =>
  migration.sql[0]?.trimStart().startsWith(noTransaction) ?? false

const verifyTarget = Effect.fnUntraced(function*(query: Query, runtime: boolean) {
  const database = yield* databaseName
  const [target] = yield* query<{ database: string; role: string }>(
    "SELECT current_database() AS database, current_user AS role"
  )
  if (target.database !== database || target.role !== (runtime ? "runtime" : "migrator")) {
    return yield* new MigrationError({ message: "Unexpected database or role" })
  }
})

// Check and status read the journals in one read-only snapshot.
const inspectAll = Effect.fnUntraced(function*(mode: "check" | "status", fixtures: boolean, runtime: boolean) {
  const sql = yield* PgClient.PgClient
  const { application, examples } = yield* journals
  const query: Query = (text, params) => sql.unsafe(text, params)

  yield* sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`
  yield* verifyTarget(query, runtime)

  const pending: Array<string> = []
  const applied: Array<string> = []
  for (const config of fixtures ? [application, examples] : [application]) {
    const changes = yield* inspect(query, config)
    applied.push(...changes.applied.map(({ name }) => name))
    if (mode === "check" && changes.pending.length) {
      return yield* new MigrationError({ message: "Pending migration " + changes.pending[0].name })
    }
    pending.push(...changes.pending.map(({ name }) => name))
  }

  return { applied: mode === "status" ? applied : [], pending }
})

/*
 * Migrating runs on one reserved connection that holds a session advisory lock, because a migration marked
 * `-- envoyos:no-transaction` cannot run inside a transaction block. Consecutive ordinary migrations commit together;
 * each no-transaction migration runs one statement at a time and is recorded after its last statement succeeds.
 */
const migrateAll = Effect.fnUntraced(function*(fixtures: boolean) {
  const sql = yield* PgClient.PgClient
  const { application, examples } = yield* journals
  const connection = yield* sql.reserve
  const query: Query = (text, params = []) => connection.execute(text, params, undefined)

  yield* query("SELECT pg_advisory_lock(" + migrationLock + ")")
  yield* Effect.addFinalizer(() => query("SELECT pg_advisory_unlock(" + migrationLock + ")").pipe(Effect.ignore))
  yield* verifyTarget(query, false)

  const installed = yield* query<{ name: string }>("SELECT extname AS name FROM pg_extension")
  const missing = extensions.find((name) => !installed.some((row) => row.name === name))
  if (missing) {
    return yield* new MigrationError({
      message: "Missing PostgreSQL extension " + missing + ". Run provisioning first."
    })
  }

  const applied: Array<string> = []
  for (const config of fixtures ? [application, examples] : [application]) {
    const { pending } = yield* inspect(query, config)
    if (!pending.length) continue

    const journal = quote(config.migrationsSchema) + "." + quote(config.migrationsTable)
    const record = (migration: MigrationMeta) =>
      query("INSERT INTO " + journal + " (hash, created_at, name) VALUES ($1, $2, $3)", [
        migration.hash,
        migration.folderMillis,
        migration.name
      ])

    const failed = (failure: SqlError.SqlError) =>
      new MigrationError({
        message: "Migration failed in " + config.migrationsFolder + " (" + databaseReason(failure) + ")"
      })

    yield* Effect.gen(function*() {
      yield* query("CREATE SCHEMA IF NOT EXISTS " + quote(config.migrationsSchema))
      yield* query(
        "CREATE TABLE IF NOT EXISTS " + journal + ` (
          id SERIAL PRIMARY KEY,
          hash text NOT NULL,
          created_at bigint,
          name text,
          applied_at timestamp with time zone DEFAULT now()
        )`
      )

      for (const group of groups(pending)) {
        if (group.outside) {
          // A concurrent build blocks no writes, so the 5 minute guard would only kill it on a large table.
          yield* query("SET statement_timeout = 0")
          yield* Effect.forEach(group.migrations[0].sql, (statement) => query(statement), { discard: true }).pipe(
            Effect.ensuring(query("RESET statement_timeout").pipe(Effect.ignore))
          )
          yield* record(group.migrations[0])
          continue
        }

        yield* query("BEGIN")
        yield* Effect.gen(function*() {
          for (const migration of group.migrations) {
            for (const statement of migration.sql) yield* query(statement)
            yield* record(migration)
          }
          yield* query("COMMIT")
        }).pipe(Effect.onError(() => query("ROLLBACK").pipe(Effect.ignore)))
      }

      yield* query("GRANT USAGE ON SCHEMA " + quote(config.migrationsSchema) + " TO runtime")
      yield* query("GRANT SELECT ON " + journal + " TO runtime")
    }).pipe(Effect.mapError(failed))

    applied.push(...pending.map(({ name }) => name))
  }

  return { applied, pending: [] }
}, Effect.scoped)

// Splits pending migrations into runs of ordinary ones and single no-transaction ones, in order.
const groups = (pending: ReadonlyArray<MigrationMeta>) => {
  const result: Array<{ readonly outside: boolean; readonly migrations: Array<MigrationMeta> }> = []
  for (const migration of pending) {
    const outside = outsideTransaction(migration)
    const last = result.at(-1)
    if (!outside && last && !last.outside) last.migrations.push(migration)
    else result.push({ outside, migrations: [migration] })
  }

  return result
}

const run = Effect.fnUntraced(function*(mode: Mode, fixtures: boolean, runtime: boolean) {
  if (mode === "migrate") return yield* migrateAll(fixtures)

  const sql = yield* PgClient.PgClient
  return yield* sql.withTransaction(inspectAll(mode, fixtures, runtime))
})

/**
 * Verifies the applied history before inspecting or applying pending batches under the migrator role. Reads the
 * journals from `MIGRATIONS_DIRECTORY` and `FIXTURE_MIGRATIONS_DIRECTORY`, resolved against the working directory.
 * Migrating fails with `MigrationError` when provisioning has not installed the `vector` or `pg_trgm` extension.
 *
 * A migration whose first line is `-- envoyos:no-transaction` runs outside a transaction, one statement per
 * `--> statement-breakpoint`, with no statement timeout. Use it for `CREATE INDEX CONCURRENTLY` on a large table. It is
 * recorded only after its last statement succeeds, so a failed one runs again in full: write each statement so a
 * rerun succeeds, for example `DROP INDEX CONCURRENTLY IF EXISTS` before the build, because a failed concurrent build
 * leaves an invalid index behind.
 *
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const runMigrations = (mode: Mode, fixtures: boolean) => run(mode, fixtures, false)

/**
 * Rejects startup when the runtime role sees divergent or pending migrations.
 *
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const checkSchema = (fixtures: boolean) => run("check", fixtures, true).pipe(Effect.asVoid)
