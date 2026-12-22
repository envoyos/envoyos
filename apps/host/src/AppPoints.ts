/**
 * Local app points pair a closed database with the signed release and its private settings.
 * @stability unstable
 * @since 0.0.1
 */
import type { PointRequest, RestoreReceipt } from "@envoyos/protocol/AppPoints"
import { Effect, FileSystem, Schema } from "effect"

import { checkOrigin, runCompose } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { activate } from "./AppStartup.ts"
import { summary } from "./AppState.ts"
import { HostPrecondition, HostStateInvalid, HostUsage, RecoveryRefused, ReviewChanged } from "./HostError.ts"
import { capture, directory, installed } from "./PointRecords.ts"
import { restoreApp } from "./RestoreApp.ts"

export { beforeUpdate, points, purgePoints, rollbackUpdate } from "./PointRecords.ts"

/**
 * Run a recovery point request for an application.
 * @internal
 */
export const runPoint = Effect.fn("Agent.runPoint")(
  function*<E = never>(
    host: OperatorHost,
    request: typeof PointRequest.Type,
    ticket: string,
    progress: (receipt: typeof RestoreReceipt.Type) => Effect.Effect<void, E> = () => Effect.void
  ) {
    const fs = yield* FileSystem.FileSystem
    if (!host.managed) {
      return yield* new HostPrecondition({
        message: "Restore points require the Console agent.",
        next: "Use the app's restore points in Console."
      })
    }
    const { id, slug, revision } = request
    const { app, dir } = yield* installed(host, id, slug)
    if (app.static) {
      return yield* new RecoveryRefused({
        message: "Static tools have no database recovery points.",
        reason: "Missing"
      })
    }
    const root = directory(host, id)
    const row = yield* Schema.decodeUnknownEffect(summary)(yield* host.request({ action: "doctor", slug })).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Unexpected application operator response." }))
    )
    const { release, digest } = yield* readSigned(dir + "/release.json")
    if (
      row.id !== id || row.revision !== revision ||
      (row.pending && row.restoring !== (request.action === "repairRestore" ? request.ticket : ticket)) ||
      row.status !== "active" || row.digest !== digest ||
      app.image !== row.image || app.origin !== row.origin || release.image !== app.image ||
      release.manifest.id !== slug
    ) {
      return yield* new ReviewChanged({ message: "Refresh the active application before continuing." })
    }
    const stopped = yield* fs.exists(root + "/stopped").pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the app state.", file: root + "/stopped" }))
    )
    const start = Effect.gen(function*() {
      if (stopped) return
      yield* activate(host, dir, app, 120)
      yield* checkOrigin(app)
    })
    if (request.action === "snapshot") {
      yield* runCompose(dir, app, "stop")
      yield* capture(host, app, dir, ticket, "manual").pipe(Effect.tapError(() => start))
      return yield* start
    }
    if (request.confirm !== slug) return yield* new HostUsage({ message: "Type the exact application name." })
    return yield* restoreApp(host, app, dir, row, request, ticket, stopped, progress)
  }
)
