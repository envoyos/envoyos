/**
 * Provides a migrated PostgreSQL database on the worker's test cluster.
 */
import { NodeServices } from "@effect/platform-node"
import { inject } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { RelyingParty } from "@envoyos/identity/passkeys/WebAuthn"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Config, ConfigProvider, Context, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"

import { Items } from "../../src/modules/fixtures/Items.ts"
import * as BrowserSession from "../../src/modules/identity/Middleware.ts"
import { serverServices } from "../fixtures/ServerServices.ts"
import { compose, DatabaseSetupError, loopback, superuser } from "./Compose.ts"

/** The cluster that the global setup started for the current Vitest worker. */
export const workerCluster = Effect.gen(function*() {
  const pool = yield* Config.Int("VITEST_POOL_ID")
  const cluster = inject("databaseClusters")[pool - 1]
  if (cluster === undefined) {
    return yield* new DatabaseSetupError({ step: "cluster", exitCode: 0, stderr: "No cluster for worker " + pool })
  }

  return cluster
})

// Vitest runs one file at a time per worker, so each file may replace its worker's `workspace` database.
const start = Effect.fnUntraced(function*(storage: boolean) {
  const cluster = yield* workerCluster

  // A template copy keeps objects and grants but not database ACLs or per-database role settings.
  const provision = yield* (yield* FileSystem.FileSystem).readFileString("infrastructure/postgres/provision.sql")
  yield* superuser(
    cluster,
    "reset",
    `DROP DATABASE IF EXISTS workspace WITH (FORCE);
CREATE DATABASE workspace TEMPLATE workspace_template;
\\connect workspace
${provision}`
  )

  const endpoint = storage ? yield* resetStorage(cluster) : undefined
  const { address, env } = cluster
  const connection = {
    ...(endpoint ? { S3_PORT: endpoint.split(":")[1], S3_SECRET: env.S3_SECRET } : {}),
    DATABASE_URL: "postgresql://runtime:" + env.RUNTIME_PASSWORD + "@" + address + "/workspace"
  }
  // The runtime services a server role provides once: the database, storage, settings, browser sessions, process
  // services and outbound HTTP.
  const runtime = Layer.mergeAll(Items.layer, StorageProvider.layer, serverServices, BrowserSession.layer).pipe(
    Layer.provideMerge([Database.layer, RelyingParty.layer]),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(connection))),
    Layer.provideMerge([NodeServices.layer, FetchHttpClient.layer])
  )

  const backup = Database.layer.pipe(
    Layer.provide([
      ConfigProvider.layer(ConfigProvider.fromUnknown({
        DATABASE_POOL_MAX: "1",
        DATABASE_URL: "postgresql://migrator:" + env.MIGRATOR_PASSWORD + "@" + address + "/workspace"
      })),
      NodeServices.layer
    ])
  )

  return { reports: cluster.reports, runtime, backup, connection }
})

// Empty the object store's bucket so no file sees another file's objects. Recreating the bucket fails while any
// object is left, so its confirmation proves the store is empty.
const resetStorage = Effect.fnUntraced(function*(cluster: Parameters<typeof compose>[0]) {
  yield* compose(cluster, "storage wait", ["up", "-d", "--wait", "seaweedfs"])
  const output = yield* compose(
    cluster,
    "storage reset",
    ["exec", "-T", "seaweedfs", "weed", "shell"],
    "fs.rm -r /buckets/workspace\ns3.bucket.create -name workspace\n"
  )
  if (!output.includes("created bucket workspace")) {
    return yield* new DatabaseSetupError({ step: "storage reset", exitCode: 0, stderr: output.slice(-4096) })
  }

  return yield* loopback(cluster, "seaweedfs", "8333")
})

export class Postgres extends Context.Service<Postgres, Effect.Success<ReturnType<typeof start>>>()("test/Postgres") {
  static readonly layer = Layer.effect(Postgres, start(false)).pipe(Layer.provide(NodeServices.layer))
  static readonly storage = Layer.effect(Postgres, start(true)).pipe(Layer.provide(NodeServices.layer))
}

/**
 * Runs a case in its file's runtime with the test clock set to `at` (Unix milliseconds). `layer(...)` shares one test
 * clock across a file's cases, so without this a case would start at whatever time the previous case left.
 */
export const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>, at = 0) =>
  TestClock.setTime(at).pipe(
    Effect.andThen(Postgres),
    Effect.flatMap(({ runtime }) => Effect.provide(effect, runtime))
  )
