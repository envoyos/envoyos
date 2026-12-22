/**
 * A fresh, empty application database on the PostgreSQL cluster the database test setup started for this worker.
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { inject } from "@effect/vitest"
import { Config, Effect, Layer, Redacted } from "effect"
import { Reactivity } from "effect/reactivity"
import { randomBytes } from "node:crypto"

/**
 * Create a database for one scope and drop it when the scope closes. The pool connects as the cluster's superuser,
 * because these tests cover the runtime's SQL, not the roles the host provisions.
 */
export const database = Layer.unwrap(Effect.gen(function*() {
  const pool = yield* Config.Int("VITEST_POOL_ID")
  // `apps/server/test/setup/Clusters.ts` provides the clusters, and `Compose.ts` beside it declares their type.
  const cluster = inject("databaseClusters")[pool - 1]
  if (cluster === undefined) return yield* Effect.die("No database cluster for Vitest worker " + pool)

  const url = (name: string) =>
    Redacted.make("postgresql://workspace:" + cluster.env.PG_PASSWORD + "@" + cluster.address + "/" + name)
  const name = "runtime_" + randomBytes(8).toString("hex")
  const admin = yield* PgClient.make({ url: url("postgres"), maxConnections: 1 }).pipe(Effect.provide(Reactivity.layer))

  yield* Effect.acquireRelease(
    admin.unsafe("CREATE DATABASE " + name),
    () => admin.unsafe("DROP DATABASE IF EXISTS " + name + " WITH (FORCE)").pipe(Effect.orDie)
  )

  return PgClient.layer({ url: url(name), maxConnections: 4 })
}))
