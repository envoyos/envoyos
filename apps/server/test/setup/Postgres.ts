import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { Database } from "@envoyos/database/Database"
import { runMigrations } from "@envoyos/database/migrations/Runner"
import { ConfigProvider, Context, Effect, Layer, Redacted, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomBytes, randomUUID } from "node:crypto"

import { Items } from "../../src/modules/fixtures/Items.ts"

const password = () => randomBytes(24).toString("hex")

const start = Effect.gen(function*() {
  const project = "envoyos-test-" + randomUUID()
  const env = {
    ENVOYOS_PG_PORT: "0",
    ENVOYOS_S3_PORT: "0",
    ENVOYOS_VALKEY_PORT: "0",
    ENVOYOS_PG_PASSWORD: password(),
    ENVOYOS_RUNTIME_PASSWORD: password(),
    ENVOYOS_MIGRATOR_PASSWORD: password(),
    ENVOYOS_ENGINE_PASSWORD: password(),
    ENVOYOS_S3_SECRET: password(),
    ENVOYOS_VALKEY_PASSWORD: password()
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
  yield* compose(["up", "-d", "--wait", "postgres"])
  yield* compose(["run", "--rm", "-T", "--no-deps", "provision"])
  const address = yield* compose(["port", "postgres", "5432"])
  if (!/^127\.0\.0\.1:\d+$/.test(address)) return yield* Effect.fail("Expected loopback database")

  const migrator = PgClient.layer({
    url: Redacted.make("postgresql://envoyos_migrator:" + env.ENVOYOS_MIGRATOR_PASSWORD + "@" + address + "/envoyos"),
    maxConnections: 2
  })
  const migrate = runMigrations("migrate", true)
  const reports = yield* Effect.all([migrate, migrate], { concurrency: 2 }).pipe(Effect.provide(migrator))

  const settings = ConfigProvider.fromUnknown({
    ENVOYOS_DATABASE_URL: "postgresql://envoyos_runtime:" + env.ENVOYOS_RUNTIME_PASSWORD + "@" + address + "/envoyos"
  })
  const runtime = Items.layer.pipe(
    Layer.provideMerge(Database.layer),
    Layer.provide([ConfigProvider.layer(settings), NodeServices.layer])
  )

  return { reports, runtime }
})

export class Postgres extends Context.Service<Postgres, Effect.Success<typeof start>>()("test/Postgres") {
  static readonly layer = Layer.effect(Postgres, start).pipe(Layer.provide(NodeServices.layer))
}
