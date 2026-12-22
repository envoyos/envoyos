/**
 * Recheck the recorded policy against the actual container and runtime login before starting a restored app.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem, Schema } from "effect"

import { attach, type Deployment, poolProblem, resourceLimits, runCompose } from "./AppCompose.ts"
import { databaseName } from "./AppDatabase.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { route } from "./AppRoutes.ts"
import { psql } from "./Docker.ts"
import { DockerFailed, HostStateInvalid, ReleaseRejected } from "./HostError.ts"

const compose = Schema.fromJsonString(Schema.Struct({
  services: Schema.Struct({ app: Schema.Struct({ environment: Schema.Struct({ DATABASE_POOL_MAX: Schema.String }) }) })
}))

/**
 * Check that the app's release matches its record and its pool fits the connection budget.
 * @internal
 */
export const verifyPool = Effect.fnUntraced(function*(postgres: string, dir: string, app: Deployment, staged?: number) {
  const fs = yield* FileSystem.FileSystem
  const { release } = yield* readSigned(dir + "/release.json")
  if (release.image !== app.image || release.manifest.id !== app.slug || release.version !== app.version) {
    return yield* new ReleaseRejected({
      message: "Restore the deployment kit matching this application.",
      reason: "Mismatch"
    })
  }
  const profile = release.manifest.database
  const expected = staged ?? (yield* resourceLimits(dir + "/..", profile)).connections
  const issue = poolProblem(profile, expected)
  if (issue) return yield* issue
  const file = dir + "/compose.json"
  const spec = yield* fs.readFileString(file).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(compose)),
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the app Compose file.", file }))
  )
  const actual = yield* psql(
    postgres,
    "postgres",
    "SELECT rolconnlimit FROM pg_roles WHERE rolcanlogin AND rolname='" + databaseName(app.id) + "';\n",
    { user: "postgres" }
  )
  if (actual !== String(expected) || spec.services.app.environment.DATABASE_POOL_MAX !== actual) {
    return yield* new ReleaseRejected({
      message: "Database limit mismatch. Restore the matching kit and PostgreSQL point before starting.",
      reason: "Mismatch"
    })
  }
})

/**
 * Start the app's containers, waiting up to `seconds`, and route a managed app.
 * @internal
 */
export const activate = Effect.fnUntraced(
  function*(host: OperatorHost, dir: string, app: Deployment, seconds: number, pending = false) {
    if (app.managed) yield* route(host, app, "prepare")

    // Stop and disable remove the bridge. Compose can reuse a detached container with the same config.
    const recreate = app.managed ? ["--force-recreate"] : []
    yield* runCompose(dir, app, "up", "-d", ...recreate, "--wait", "--wait-timeout", String(seconds)).pipe(
      Effect.mapError((error) =>
        new DockerFailed({
          message: "Startup failed. Check the runtime database, migration journal and issuer.",
          command: error.command,
          reason: error.reason,
          exitCode: error.exitCode
        })
      )
    )
    if (app.managed) yield* route(host, app, pending ? "probe" : true)
  }
)

/**
 * Start an app: static apps get a route, others a verified pool and running containers.
 * @internal
 */
export const start = Effect.fnUntraced(
  function*(host: OperatorHost, dir: string, app: Deployment, staged?: number, pending = false) {
    if (app.static) return yield* route(host, app, pending ? "probe" : true)
    const postgres = yield* host.postgres
    yield* verifyPool(postgres, dir, app, staged)
    yield* attach(postgres, app)
    yield* activate(host, dir, app, 60, pending)
  }
)
