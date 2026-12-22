/**
 * Observe one managed deployment and bound automatic retries after an unexpected stop.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { AppSample, diagnosis } from "@envoyos/protocol/DiagnosticsHost"
import { Clock, Effect, FileSystem, Schema } from "effect"

import { type Deployment, resourceLimits } from "./AppCompose.ts"
import { readLogs } from "./AppLogs.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { container } from "./AppRoutes.ts"
import { start } from "./AppStartup.ts"
import { active } from "./AppState.ts"
import { docker } from "./Docker.ts"
import { HostStateInvalid, ReviewChanged } from "./HostError.ts"
import { write } from "./Installation.ts"
import { directory } from "./PointRecords.ts"

const Attempts = Schema.Struct({ count: Schema.Int, next: Schema.Int })

const attempts = Effect.fnUntraced(function*(path: string) {
  const fs = yield* FileSystem.FileSystem
  const unreadable = () => new HostStateInvalid({ message: "Cannot read the app restart attempts.", file: path })

  return (yield* fs.exists(path).pipe(Effect.mapError(unreadable)))
    ? yield* fs.readFileString(path).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Attempts))),
      Effect.mapError(unreadable)
    )
    : { count: 0, next: 0 }
})

/**
 * Restart a stopped app container within its restart budget and report whether it runs.
 * @internal
 */
export const restartStopped = Effect.fn("Agent.restartStopped")(
  function*(host: OperatorHost, dir: string, app: Deployment) {
    const file = directory(host, app.id) + "/restarts.json"
    const prior = yield* attempts(file)
    const now = yield* Clock.currentTimeMillis

    if (prior.next > now || prior.count >= 3) return false

    yield* write(file, { count: prior.count + 1, next: now + 60000 * 2 ** prior.count })

    return yield* Effect.isSuccess(start(host, dir, app))
  }
)

const readSample = Effect.fnUntraced(
  function*(app: Deployment) {
    const raw = yield* docker(["exec", yield* container(app), "head", "-c", "4096", "/tmp/envoyos-health"])

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(AppSample))(raw)
  },
  Effect.timeout("3 seconds"),
  Effect.orElseSucceed(() => undefined)
)

/**
 * Inspect one managed app and record any issue Console should show.
 * @internal
 */
export const inspectApp = Effect.fnUntraced(function*(
  host: OperatorHost,
  app: typeof Managed.Type,
  issues: Map<string, string>
) {
  const fs = yield* FileSystem.FileSystem
  const path = directory(host, app.id)
  const file = path + "/restarts.json"
  const retry = yield* attempts(file)
  const current = yield* active(path)

  if (
    !current?.app.managed || current.app.project !== host.project || current.app.id !== app.id ||
    current.app.slug !== app.slug || current.app.static
  ) return yield* new ReviewChanged({ message: "The application deployment changed. Refresh and try again." })

  const profile = current.app.database
  const limits = yield* resourceLimits(path, profile)
  const [sample, logs] = yield* Effect.all([
    app.running ? readSample(current.app) : Effect.succeed(undefined),
    app.status === "removed" ? Effect.succeed(undefined) : readLogs(current.app)
  ], { concurrency: 2 })

  const now = yield* Clock.currentTimeMillis
  const reason = diagnosis(sample, now)

  const stopped = yield* fs.exists(path + "/stopped").pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the app state.", file: path + "/stopped" }))
  )
  if (app.status === "active" && !app.sleeping && !stopped) {
    if (!app.running) {
      issues.set(
        "app." + app.slug,
        app.slug +
          (retry.count >= 3
            ? " exhausted automatic restarts. Check logs and repair."
            : " stopped unexpectedly. Automatic restart pending.")
      )
    } else if (reason) {
      issues.set("app." + app.slug, app.slug + " (" + reason + ")")
    } else if (!app.healthy) {
      issues.set(
        "app." + app.slug,
        app.slug + " is running but its public health check failed. Check routes and logs."
      )
    } else if (retry.count > 0 && now >= retry.next) {
      yield* fs.remove(file, { force: true }).pipe(
        Effect.mapError(() => new HostStateInvalid({ message: "Cannot reset the app restart attempts.", file }))
      )
    }

    if (app.running && sample && !reason) {
      if (sample.worker === "stopped" || sample.worker === "unavailable") {
        issues.set("worker." + app.slug, app.slug + " worker unavailable. Check its credential and grants.")
      }
      if (sample.issuer === "unavailable") {
        issues.set("issuer." + app.slug, app.slug + " issuer unavailable. Check Core and DNS.")
      }
    }

    if (parseFloat(app.cpu) >= limits.cpu * 90) {
      issues.set("cpu." + app.slug, app.slug + " is near its CPU limit. Inspect jobs and request traces.")
    }
  }

  return {
    id: app.id,
    limits,
    attempts: retry.count,
    ...profile ? { profile } : {},
    ...sample ? { sample } : {},
    ...logs ? { logs } : {}
  }
})
