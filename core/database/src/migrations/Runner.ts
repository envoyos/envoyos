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
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"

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

const application = {
  migrationsFolder: "apps/server/drizzle",
  migrationsSchema: "envoyos_metadata",
  migrationsTable: "migrations"
}

const examples = {
  ...application,
  migrationsFolder: "apps/server/drizzle-fixtures",
  migrationsTable: "fixture_migrations"
}

const inspect = Effect.fnUntraced(function*(sql: PgClient.PgClient, config: typeof application) {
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

  if (mode === "migrate") {
    // Take a new snapshot after waiting for an earlier runner to commit.
    yield* sql`SET TRANSACTION ISOLATION LEVEL READ COMMITTED`
    yield* sql`SELECT pg_advisory_xact_lock(hashtextextended('envoyos.migrations', 0))`
  } else {
    yield* sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`
  }

  const [target] = yield* sql<{ database: string; role: string }>`
    SELECT current_database() AS database, current_user AS role
  `
  if (target.database !== "envoyos" || target.role !== (runtime ? "envoyos_runtime" : "envoyos_migrator")) {
    return yield* new MigrationError({ message: "Unexpected database or role" })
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

    yield* sql`GRANT USAGE ON SCHEMA ${sql(config.migrationsSchema)} TO envoyos_runtime`
    yield* sql`GRANT SELECT ON ${sql(config.migrationsSchema)}.${sql(config.migrationsTable)} TO envoyos_runtime`
    applied.push(...changes.pending)
  }

  return { applied, pending }
})

const run = Effect.fnUntraced(function*(mode: Mode, fixtures: boolean, runtime: boolean) {
  const sql = yield* PgClient.PgClient
  return yield* sql.withTransaction(reconcile(mode, fixtures, runtime))
})

/**
 * Verifies the applied history before inspecting or applying pending batches under the migrator role.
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
