import * as PgDrizzle from "drizzle-orm/effect-postgres"
import { Context, Layer } from "effect"
import { relations } from "./relations.ts"

/**
 * The Drizzle database, on Effect's Postgres client.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Database extends Context.Service<Database, PgDrizzle.EffectPgDatabase<typeof relations>>()(
  "@envoyos/tide-server/Database"
) {
  static readonly layer = Layer.effect(Database, PgDrizzle.makeWithDefaults({ relations }))
}

/**
 * A transaction of the app's database, as `Database.transaction` hands it to its body.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Transaction = Parameters<Parameters<Database["Service"]["transaction"]>[0]>[0]

/**
 * Where a write goes: the database itself, or a transaction a caller has open.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Executor = Database["Service"] | Transaction
