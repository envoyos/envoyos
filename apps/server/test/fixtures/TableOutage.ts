import { NodeServices } from "@effect/platform-node"
import { ConfigProvider, Effect } from "effect"

import { superuser } from "../setup/Compose.ts"
import { workerCluster } from "../setup/Postgres.ts"

const rename = Effect.fnUntraced(function*(from: string, to: string) {
  // The test under way may provide its own fixture settings, so read the worker's cluster from the environment.
  const cluster = yield* workerCluster.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnv())))

  yield* superuser(cluster, "rename " + from, `\\connect workspace\nALTER TABLE ${from} RENAME TO ${to};`)
}, Effect.provide(NodeServices.layer))

/**
 * Runs `effect` while `table` (`schema.name`) cannot be queried, so every statement that reads it fails with a real
 * database error. The runtime role cannot change tables, so the superuser renames it and restores it afterwards.
 */
export const withoutTable = <A, E, R>(table: string, effect: Effect.Effect<A, E, R>) => {
  const [schema, name] = table.split(".")
  const hidden = name + "_unavailable"

  return Effect.acquireUseRelease(
    Effect.orDie(rename(table, hidden)),
    () => effect,
    () => Effect.orDie(rename(schema + "." + hidden, name))
  )
}
