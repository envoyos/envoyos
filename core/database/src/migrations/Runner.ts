/**
 * Serialized Drizzle migrations and checks for divergent history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import * as PgDrizzle from "drizzle-orm/effect-postgres"
import { migrate } from "drizzle-orm/effect-postgres/migrator"
import { readMigrationFiles } from "drizzle-orm/migrator"
import { getMigrationsToRun } from "drizzle-orm/migrator.utils"
import * as Config from "effect/Config"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Path from "effect/Path"

import { databaseName } from "../DatabaseConfig.ts"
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

interface Journal {
  readonly migrationsFolder: string
  readonly migrationsSchema: string
  readonly migrationsTable: string
}

// Provisioning creates these as a superuser. The migrator usually cannot, so the runner only checks.
const extensions = ["vector", "pg_trgm"]

const journals = Effect.gen(function*() {
  const path = yield* Path.Path
  const application = yield* Config.String("MIGRATIONS_DIRECTORY").pipe(Config.withDefault("apps/server/drizzle"))
  const examples = yield* Config.String("FIXTURE_MIGRATIONS_DIRECTORY").pipe(
    Config.withDefault("apps/server/drizzle-fixtures")
  )

  return {
    application: {
      migrationsFolder: path.resolve(application),
      migrationsSchema: "metadata",
      migrationsTable: "migrations"
    },
    examples: {
      migrationsFolder: path.resolve(examples),
      migrationsSchema: "metadata",
      migrationsTable: "fixture_migrations"
    }
  }
})

const inspect = Effect.fnUntraced(function*(sql: PgClient.PgClient, config: Journal) {
  const localMigrations = yield* Effect.try({
    try: () => readMigrationFiles(config),
    catch: () => new MigrationError({ message: "Cannot read " + config.migrationsFolder })
  })
  if (!localMigrations.length) {
    return yield* new MigrationError({ message: "No migrations in " + config.migrationsFolder })
  }

  const name = config.migrationsSchema + "." + config.migrationsTable
  const [journal] = yield* sql<{ present: boolean }>`SELECT to_regclass(${name}) IS NOT NULL AS present`
  const dbMigrations = journal.present
    ? yield* sql<{ id: number; hash: string; created_at: string; name: string | null }>`
        SELECT id, hash, created_at::text, name
        FROM ${sql(config.migrationsSchema)}.${sql(config.migrationsTable)} ORDER BY id
      `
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

  const pending = getMigrationsToRun({ localMigrations, dbMigrations: [...dbMigrations] })

  return {
    applied: localMigrations.slice(0, dbMigrations.length).map(({ name }) => name),
    pending: pending.map(({ name }) => name)
  }
})

const reconcile = Effect.fnUntraced(function*(mode: Mode, fixtures: boolean, runtime: boolean) {
  const sql = yield* PgClient.PgClient
  const { application, examples } = yield* journals
  const database = yield* databaseName

  if (mode === "migrate") {
    // Take a new snapshot after waiting for an earlier runner to commit.
    yield* sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`
    yield* sql`SELECT pg_advisory_xact_lock(hashtextextended('workspace.migrations', 0))`
  } else {
    yield* sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`
  }

  const [target] = yield* sql<{ database: string; role: string }>`
    SELECT current_database() AS database, current_user AS role
  `
  if (target.database !== database || target.role !== (runtime ? "runtime" : "migrator")) {
    return yield* new MigrationError({ message: "Unexpected database or role" })
  }

  if (mode === "migrate") {
    const installed = yield* sql<{ name: string }>`SELECT extname AS name FROM pg_extension`
    const missing = extensions.find((name) => !installed.some((row) => row.name === name))
    if (missing) {
      return yield* new MigrationError({
        message: "Missing PostgreSQL extension " + missing + ". Run provisioning first."
      })
    }
  }

  const pending: Array<string> = []
  const applied: Array<string> = []

  for (const config of fixtures ? [application, examples] : [application]) {
    const changes = yield* inspect(sql, config)
    if (mode === "status") applied.push(...changes.applied)
    if (!changes.pending.length) continue
    if (mode === "check") return yield* new MigrationError({ message: "Pending migration " + changes.pending[0] })

    if (mode === "status") {
      pending.push(...changes.pending)
      continue
    }

    const db = yield* PgDrizzle.makeWithDefaults()

    // The native migrator reads the files synchronously before returning its Effect.
    const apply = yield* Effect.try({
      try: () => migrate(db, config),
      catch: () => new MigrationError({ message: "Cannot read " + config.migrationsFolder })
    })
    yield* apply.pipe(
      Effect.mapError((failure) => {
        const reason = databaseReason(failure)
        return new MigrationError({ message: "Migration failed in " + config.migrationsFolder + " (" + reason + ")" })
      })
    )

    yield* sql`GRANT USAGE ON SCHEMA ${sql(config.migrationsSchema)} TO runtime`
    yield* sql`GRANT SELECT ON ${sql(config.migrationsSchema)}.${sql(config.migrationsTable)} TO runtime`
    applied.push(...changes.pending)
  }

  return { applied, pending }
})

const run = Effect.fnUntraced(function*(mode: Mode, fixtures: boolean, runtime: boolean) {
  const sql = yield* PgClient.PgClient
  return yield* sql.withTransaction(reconcile(mode, fixtures, runtime))
})

/**
 * Verifies the applied history before inspecting or applying pending batches under the migrator role. Reads the
 * journals from `MIGRATIONS_DIRECTORY` and `FIXTURE_MIGRATIONS_DIRECTORY`, resolved against the working directory.
 * Migrating fails with `MigrationError` when provisioning has not installed the `vector` or `pg_trgm` extension.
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
