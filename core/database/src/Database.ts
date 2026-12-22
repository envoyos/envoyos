/**
 * Scoped application database pool and Drizzle transactions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { defineRelations } from "drizzle-orm"
import * as PgDrizzle from "drizzle-orm/effect-postgres"
import { Context, Effect, Layer } from "effect"
import type { SqlError } from "effect/sql"

import { databaseConfig, migratorConnection } from "./DatabaseConfig.ts"
import { idempotency } from "./schema/Idempotency.ts"

const relations = defineRelations({ idempotency })
const pool = Layer.unwrap(Effect.map(databaseConfig, (config) => PgClient.layer(config)))

/**
 * Service that runs Drizzle queries with the application's PostgreSQL role and connection pool.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Database extends Context.Service<Database, PgDrizzle.EffectPgDatabase<typeof relations>>()(
  "@envoyos/database/Database"
) {
  private static readonly drizzle = Layer.effect(Database, PgDrizzle.makeWithDefaults({ relations }))

  static readonly layer = Database.drizzle.pipe(Layer.provideMerge(pool))

  static readonly offline = Database.drizzle.pipe(
    Layer.provideMerge(
      Layer.unwrap(
        Effect.map(
          migratorConnection,
          (config) => PgClient.layer({ ...config, maxConnections: 2, applicationName: "recovery" })
        )
      )
    )
  )
}

/**
 * A transaction shared by operations that must commit or roll back together.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Transaction = Parameters<Parameters<Database["Service"]["transaction"]>[0]>[0]

/**
 * The transaction of the current unit of work. `withTransaction` provides it, so an operation that must share its
 * caller's transaction requires it in `R` instead of taking it as a parameter.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CurrentTransaction extends Context.Service<CurrentTransaction, Transaction>()(
  "@envoyos/database/Database/CurrentTransaction"
) {}

/**
 * Runs `self` in one transaction of the runtime database and provides that transaction as `CurrentTransaction`.
 * Inside an open transaction it nests as a savepoint, so `self` commits or rolls back with its caller.
 *
 * @stability unstable
 * @category transactions
 * @since 0.0.1
 */
export const withTransaction = <A, E, R>(
  self: Effect.Effect<A, E, R>
): Effect.Effect<A, E | SqlError.SqlError, Database | Exclude<R, CurrentTransaction>> =>
  Database.use((db) => db.transaction((tx) => Effect.provideService(self, CurrentTransaction, tx)))
