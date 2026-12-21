/**
 * Operator interface to migration history and compatibility checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import { localMigratorUrl, migrationsConfig, migratorConnection } from "../DatabaseConfig.ts"
import { databaseReason } from "../DatabaseError.ts"
import { MigrationError, runMigrations } from "./Runner.ts"

/**
 * Runs the selected migration operation with the migrator role and reports the affected batches. Fixture migrations
 * run when `options.fixtures` is set or `FIXTURES` is true.
 *
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const executeMigrations = Effect.fn("Database.executeMigrations")(
  function*(mode: "migrate" | "check" | "status", options?: { readonly fixtures?: boolean | undefined }) {
    const fixtures = options?.fixtures || (yield* migrationsConfig).fixtures
    const client = PgClient.layer({
      ...yield* migratorConnection,
      maxConnections: 1,
      applicationName: "migrator"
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
    return new MigrationError({ message: "Migration database operation failed (" + databaseReason(error) + ")" })
  })
)

const operation = (mode: "migrate" | "status" | "check") =>
  Command.make(
    mode,
    {
      local: Flag.Boolean("local").pipe(Flag.withDefault(false)),
      fixtures: Flag.Boolean("fixtures").pipe(Flag.withDefault(false))
    },
    ({ local, fixtures }) => Effect.gen(function*() {
      if (!local) return yield* executeMigrations(mode, { fixtures })

      const url = yield* localMigratorUrl

      // The environment still supplies the migration directories and the database name.
      const settings = ConfigProvider.fromUnknown({ DATABASE_MIGRATION_URL: Redacted.value(url) }).pipe(
        ConfigProvider.orElse(ConfigProvider.fromEnv())
      )

      return yield* executeMigrations(mode, { fixtures }).pipe(Effect.provide(ConfigProvider.layer(settings)))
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
