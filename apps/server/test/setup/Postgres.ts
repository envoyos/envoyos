import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { Database } from "@envoyos/database/Database"
import { runMigrations } from "@envoyos/database/migrations/Runner"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Context, Effect, Layer, Redacted, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomBytes, randomUUID } from "node:crypto"

import { Items } from "../../src/modules/fixtures/Items.ts"

const start = Effect.fnUntraced(function*(storage: boolean) {
  const project = "workspace-test-" + randomUUID()
  const env = {
    PG_PORT: "0",
    HTTPS_PORT: "0",
    S3_PORT: "0",
    VALKEY_PORT: "0",
    PG_PASSWORD: randomBytes(24).toString("hex"),
    RUNTIME_PASSWORD: randomBytes(24).toString("hex"),
    MIGRATOR_PASSWORD: randomBytes(24).toString("hex"),
    ENGINE_PASSWORD: randomBytes(24).toString("hex"),
    S3_SECRET: randomBytes(24).toString("hex"),
    VALKEY_PASSWORD: randomBytes(24).toString("hex")
  }
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const compose = Effect.fnUntraced(function*(args: ReadonlyArray<string>) {
    const child = yield* spawner.spawn(ChildProcess.make("docker", [
      "compose",
      "-p",
      project,
      "--env-file",
      "/dev/null",
      "-f",
      "infrastructure/compose.dev.yaml",
      ...args
    ], { env, extendEnv: true, stderr: "inherit" }))

    const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
    if ((yield* child.exitCode) !== 0) return yield* Effect.fail("PostgreSQL test setup failed: " + args[0])
    return output.trim()
  }, Effect.scoped)

  yield* Effect.addFinalizer(() => compose(["down", "-v"]).pipe(Effect.orDie))
  yield* compose(["up", "-d", "--wait", "postgres", ...(storage ? ["seaweedfs"] : [])])
  yield* compose(["run", "--rm", "-T", "--no-deps", "provision"])
  const address = yield* compose(["port", "postgres", "5432"])
  if (!/^127\.0\.0\.1:\d+$/.test(address)) return yield* Effect.fail("Expected loopback database")

  const migrator = PgClient.layer({
    url: Redacted.make("postgresql://migrator:" + env.MIGRATOR_PASSWORD + "@" + address + "/workspace"),
    maxConnections: 2
  })
  const migrate = runMigrations("migrate", true)
  const reports = yield* Effect.all([migrate, migrate], { concurrency: 2 }).pipe(Effect.provide(migrator))

  const endpoint = storage ? yield* compose(["port", "seaweedfs", "8333"]) : undefined
  if (endpoint && !/^127\.0\.0\.1:\d+$/.test(endpoint)) return yield* Effect.fail("Expected loopback storage")

  const connection = {
    ...(endpoint ? { S3_PORT: endpoint.split(":")[1], S3_SECRET: env.S3_SECRET } : {}),
    DATABASE_URL: "postgresql://runtime:" + env.RUNTIME_PASSWORD + "@" + address + "/workspace"
  }
  const settings = ConfigProvider.fromUnknown(connection)
  const runtime = Layer.merge(Items.layer, StorageProvider.layer).pipe(
    Layer.provideMerge(Database.layer),
    Layer.provide([ConfigProvider.layer(settings), NodeServices.layer])
  )

  const backup = Database.layer.pipe(
    Layer.provide([
      ConfigProvider.layer(ConfigProvider.fromUnknown({
        DATABASE_POOL_MAX: "1",
        DATABASE_URL: "postgresql://migrator:" + env.MIGRATOR_PASSWORD + "@" + address +
          "/workspace"
      })),
      NodeServices.layer
    ])
  )

  return { reports, runtime, backup, connection }
})

export class Postgres extends Context.Service<Postgres, Effect.Success<ReturnType<typeof start>>>()("test/Postgres") {
  static readonly layer = Layer.effect(Postgres, start(false)).pipe(Layer.provide(NodeServices.layer))
  static readonly storage = Layer.effect(Postgres, start(true)).pipe(Layer.provide(NodeServices.layer))
}
