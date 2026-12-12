/**
 * Operator interface to migration history and compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"

import { MigrationError, runMigrations } from "./Runner.ts"

/**
 * Shared connection for offline operations against the migration journal.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const migratorConnection = Effect.gen(function*() {
  const file = yield* Config.option(Config.String("ENVOYOS_MIGRATOR_PASSWORD_FILE"))
  if (Option.isNone(file)) return { url: yield* Config.Redacted("ENVOYOS_DATABASE_MIGRATION_URL") }

  const fs = yield* FileSystem.FileSystem
  const password = Redacted.make((yield* fs.readFileString(file.value)).trimEnd())

  return { host: "postgres", port: 5432, database: "envoyos", username: "envoyos_migrator", password }
})

/**
 * Runs the selected migration operation with the migrator role and reports the affected batches.
 *
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const executeMigrations = Effect.fn("Database.executeMigrations")(
  function*(mode: "migrate" | "check" | "status") {
    const fixtures = yield* Config.Boolean("ENVOYOS_FIXTURES").pipe(Config.withDefault(false))
    const client = PgClient.layer({
      ...yield* migratorConnection,
      maxConnections: 1,
      acquireTimeout: "10 seconds",
      applicationName: "envoyos_migrator",
      startupParameters: { lock_timeout: "30s", statement_timeout: "5min" }
    })

    const { applied, pending } = yield* runMigrations(mode, fixtures).pipe(Effect.provide(client))

    if (mode !== "check") yield* Console.log("Applied", applied)
    if (mode !== "migrate") yield* Console.log("Pending", pending)
  },
  Effect.mapError((error) => {
    if (error instanceof MigrationError) return error
    if (error._tag === "ConfigError") return new MigrationError({ message: "Invalid database migration configuration" })
    if (error._tag === "PlatformError") {
      return new MigrationError({ message: "Cannot read migration files or credentials" })
    }
    return new MigrationError({ message: "Migration database operation failed (" + error.reason._tag + ")" })
  })
)

const operation = (mode: "migrate" | "status" | "check") =>
  Command.make(
    mode,
    { local: Flag.Boolean("local").pipe(Flag.withDefault(false)) },
    ({ local }) => Effect.gen(function*() {
      if (!local) return yield* executeMigrations(mode)

      const provider = yield* ConfigProvider.fromDotEnv({ path: ".env.dev.local" })
      const port = yield* Config.Port("ENVOYOS_PG_PORT").parse(provider)
      const password = yield* Config.Redacted("ENVOYOS_MIGRATOR_PASSWORD").parse(provider)

      const url = new URL("postgresql://envoyos_migrator@127.0.0.1:" + port + "/envoyos")
      url.password = Redacted.value(password)

      return yield* executeMigrations(mode).pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_DATABASE_MIGRATION_URL: url.href,
        ENVOYOS_FIXTURES: "true"
      }))))
    })
  )

/**
 * CLI commands for checking, inspecting and applying the migration history.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const database = Command.make("database").pipe(
  Command.withDescription("Manage EnvoyOS PostgreSQL migrations"),
  Command.withSubcommands([operation("migrate"), operation("status"), operation("check")])
)
