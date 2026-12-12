import * as PgClient from "@effect/sql-pg/PgClient"
import { defineRelations } from "drizzle-orm"
import * as PgDrizzle from "drizzle-orm/effect-postgres"
import { Context, Effect, Layer } from "effect"

import { databaseConfig } from "./DatabaseConfig.ts"
import { idempotency } from "./schema/Idempotency.ts"

const relations = defineRelations({ idempotency })
const pool = Layer.unwrap(Effect.map(databaseConfig, (config) => PgClient.layer(config)))

/** @stability unstable */
export class Database extends Context.Service<Database, PgDrizzle.EffectPgDatabase<typeof relations>>()(
  "@envoyos/database/Database"
) {
  static readonly layer = Layer.effect(Database, PgDrizzle.makeWithDefaults({ relations })).pipe(
    Layer.provideMerge(pool)
  )
}

/** @stability unstable */
export type Transaction = Parameters<Parameters<Database["Service"]["transaction"]>[0]>[0]
