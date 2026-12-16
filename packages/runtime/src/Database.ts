/**
 * Scoped PostgreSQL pool for one independent application database.
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { applicationId } from "@envoyos/sdk/Identifiers"
import { Config, Effect, Layer, Option, Schema } from "effect"
import { createHash } from "node:crypto"

/** @internal */
export const configuredPool = Config.option(Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 })),
  "DATABASE_POOL_MAX"
))

/**
 * Read a dedicated application URL from the current ConfigProvider. The Layer owns the pool.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const database = Layer.unwrap(Effect.gen(function*() {
  const url = yield* Config.Redacted("DATABASE_URL")
  const maxConnections = Option.getOrElse(yield* configuredPool, () => 3)

  return PgClient.layer({
    url,
    maxConnections,
    acquireTimeout: "5 seconds",
    connectTimeout: "5 seconds",
    idleTimeout: "60 seconds",
    startupParameters: { statement_timeout: "15000" }
  })
}))

/**
 * History failed validation or the database aborted the transaction. SQL and connection strings stay private.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class MigrationError extends Schema.TaggedError<MigrationError>()("MigrationError", {
  reason: Schema.Literals(["Invalid", "Divergent", "Database"])
}) {}

const history = Schema.Array(Schema.Struct({
  version: Schema.Int,
  sql: Schema.NonEmptyString.check(Schema.isPattern(/\S/))
})).check(Schema.makeFilter((steps) => steps.every((step, index) => step.version === index + 1)))

const prepare = Effect.fnUntraced(function*(app: string, steps: typeof history.Type) {
  if (!Schema.is(applicationId)(app) || !Schema.is(history)(steps)) {
    return yield* new MigrationError({ reason: "Invalid" })
  }

  return steps.map((step) => ({ ...step, digest: createHash("sha256").update(step.sql).digest("hex") }))
})

const applied = Effect.fnUntraced(function*(app: string, plan: ReadonlyArray<{ digest: string }>) {
  const sql = yield* PgClient.PgClient
  const previous = yield* sql<
    { version: number; app: string; digest: string }
  >`SELECT version, app, digest FROM app_migrations ORDER BY version`

  if (
    previous.some((row, index) => row.app !== app || row.version !== index + 1 || row.digest !== plan[index]?.digest)
  ) {
    return yield* new MigrationError({ reason: "Divergent" })
  }

  return previous.length
})

/**
 * Verify the complete migration history with SELECT only. Run under the restricted runtime role.
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const verify = Effect.fn("App.verify")(function*(app: string, steps: typeof history.Type) {
  const plan = yield* prepare(app, steps)
  const count = yield* applied(app, plan).pipe(
    Effect.mapError((error) => error instanceof MigrationError ? error : new MigrationError({ reason: "Database" }))
  )
  if (count !== plan.length) return yield* new MigrationError({ reason: "Divergent" })
})

/**
 * Apply trusted, transactional SQL in version order starting at 1. Supply the complete history.
 * Use one database per app. Do not include transaction control statements or user input.
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const migrate = Effect.fn("App.migrate")(function*(app: string, steps: typeof history.Type) {
  const plan = yield* prepare(app, steps)
  const sql = yield* PgClient.PgClient
  return yield* sql.withTransaction(Effect.gen(function*() {
    yield* sql`SET LOCAL statement_timeout = '5min'`
    yield* sql`SET LOCAL lock_timeout = '15s'`
    yield* sql`SELECT pg_advisory_xact_lock(hashtextextended('envoyos.app_migrations',0))`
    yield* sql`CREATE TABLE IF NOT EXISTS app_migrations (
      version integer PRIMARY KEY, app text NOT NULL, digest text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`

    const count = yield* applied(app, plan)
    for (const step of plan.slice(count)) {
      for (const statement of step.sql.split("--> statement-breakpoint")) {
        if (statement.trim()) yield* sql.unsafe(statement).unprepared
      }
      yield* sql`INSERT INTO app_migrations (version,app,digest) VALUES (${step.version},${app},${step.digest})`
    }

    return plan.length - count
  })).pipe(
    Effect.mapError((error) => error instanceof MigrationError ? error : new MigrationError({ reason: "Database" }))
  )
})
