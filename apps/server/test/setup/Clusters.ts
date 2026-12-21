import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { developmentPassword } from "@envoyos/crypto/Random"
import { runMigrations } from "@envoyos/database/migrations/Runner"
import { Config, Effect, Exit, Option, Predicate, Redacted, Schema, Scope } from "effect"
import type { TestProject } from "vitest/node"

import { type Cluster, command, compose, DatabaseSetupError, loopback, superuser } from "./Compose.ts"

const prefix = "envoyos-test-"
const stale = /^envoyos-test-(\d+)-\d+$/

const ComposeProjects = Schema.fromJsonString(Schema.Array(Schema.Struct({ Name: Schema.String })))

// Pruning removes containers and volumes, so it must only ever reach the developer's own Docker daemon.
const requireLocalDocker = Effect.gen(function*() {
  const context = yield* command("docker context", "docker", ["context", "show"])
  const endpoint = yield* command("docker context", "docker", [
    "context",
    "inspect",
    context,
    "--format",
    "{{.Endpoints.docker.Host}}"
  ])
  const remote = yield* Config.option(Config.String("DOCKER_HOST"))
  if (!endpoint.startsWith("unix://") || Option.isSome(remote)) {
    return yield* new DatabaseSetupError({ step: "docker context", exitCode: 0, stderr: "Use a local Docker socket" })
  }
})

const alive = (pid: number) =>
  Effect.sync(() => {
    try {
      process.kill(pid, 0)
      return true
    } catch (error) {
      // EPERM means the process exists under another user.
      return Predicate.hasProperty(error, "code") && error.code === "EPERM"
    }
  })

// A killed run skips its teardown. Remove the projects whose runner process is gone.
const pruneStale = Effect.gen(function*() {
  const listing = yield* command("compose ls", "docker", ["compose", "ls", "--all", "--format", "json"])
  const projects = yield* Schema.decodeEffect(ComposeProjects)(listing || "[]").pipe(
    Effect.mapError(() => new DatabaseSetupError({ step: "compose ls", exitCode: 0, stderr: listing.slice(-4096) }))
  )

  yield* Effect.forEach(projects, ({ Name }) =>
    Effect.gen(function*() {
      const pid = stale.exec(Name)?.[1]
      if (pid === undefined || (yield* alive(Number(pid)))) return

      yield* command("prune " + Name, "docker", ["compose", "-p", Name, "down", "-v", "--remove-orphans"])
    }), { concurrency: "unbounded", discard: true })
})

const start = Effect.fnUntraced(function*(project: string) {
  const env = {
    PG_PORT: "0",
    HTTPS_PORT: "0",
    S3_PORT: "0",
    VALKEY_PORT: "0",
    PG_PASSWORD: developmentPassword(),
    RUNTIME_PASSWORD: developmentPassword(),
    MIGRATOR_PASSWORD: developmentPassword(),
    ENGINE_PASSWORD: developmentPassword(),
    S3_SECRET: developmentPassword(),
    VALKEY_PASSWORD: developmentPassword()
  }
  const cluster = { project, env }

  yield* Effect.addFinalizer(() => compose(cluster, "down", ["down", "-v"]).pipe(Effect.orDie))
  yield* compose(cluster, "up", ["up", "-d", "--wait", "postgres"])

  const database = Effect.gen(function*() {
    yield* compose(cluster, "provision", ["run", "--rm", "-T", "--no-deps", "provision"])
    const address = yield* loopback(cluster, "postgres", "5432")
    const container = yield* compose(cluster, "ps", ["ps", "-q", "postgres"])

    // Two concurrent runners keep the check that migrations serialize on the advisory lock.
    const migrate = runMigrations("migrate", true)
    const reports = yield* Effect.all([migrate, migrate], { concurrency: 2 }).pipe(
      Effect.provide(PgClient.layer({
        url: Redacted.make("postgresql://migrator:" + env.MIGRATOR_PASSWORD + "@" + address + "/workspace"),
        maxConnections: 2
      }))
    )

    yield* superuser(
      cluster,
      "template",
      `CREATE DATABASE workspace_template TEMPLATE workspace;
ALTER DATABASE workspace_template ALLOW_CONNECTIONS false;`
    )

    return { address, container, reports }
  })

  // The object store takes seconds to start, so it starts once per cluster, beside the migrations. Storage tests
  // empty its bucket instead of recreating it.
  const storage = compose(cluster, "storage up", ["up", "-d", "--wait", "seaweedfs"])
  const [{ address, container, reports }] = yield* Effect.all([database, storage], { concurrency: 2 })

  return { project, address, container, env, reports } satisfies Cluster
})

/**
 * Starts one PostgreSQL cluster per database test worker. Each test file then clones a fresh `workspace` database
 * from the migrated template on its worker's cluster.
 */
export default (project: TestProject) =>
  Effect.runPromise(
    Effect.gen(function*() {
      yield* requireLocalDocker
      yield* pruneStale

      const scope = yield* Scope.make()
      const names = Array.from({ length: project.config.maxWorkers }, (_, n) => prefix + process.pid + "-" + (n + 1))
      const clusters = yield* Effect.forEach(names, start, { concurrency: "unbounded" }).pipe(
        Scope.provide(scope),
        Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
      )
      project.provide("databaseClusters", clusters)

      return () => Effect.runPromise(Scope.close(scope, Exit.void).pipe(Effect.provide(NodeServices.layer)))
    }).pipe(Effect.provide(NodeServices.layer))
  )
