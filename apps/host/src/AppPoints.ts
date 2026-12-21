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
import { capture, directory, installed } from "./PointRecords.ts"
import { restoreApp } from "./RestoreApp.ts"

export { beforeUpdate, points, purgePoints, rollbackUpdate } from "./PointRecords.ts"

/** @internal */
export const runPoint = Effect.fn("Agent.runPoint")(
  function*(
    host: OperatorHost,
    request: typeof PointRequest.Type,
    ticket: string,
    progress: (receipt: typeof RestoreReceipt.Type) => Effect.Effect<void, unknown> = () => Effect.void
  ) {
    const fs = yield* FileSystem.FileSystem
    if (!host.managed) return yield* Effect.fail("Restore points require the Console agent.")
    const { id, slug, revision } = request
    const { app, dir } = yield* installed(host, id, slug)
    if (app.static) return yield* Effect.fail("Static tools have no database recovery points.")
    const root = directory(host, id)
    const row = yield* Schema.decodeUnknownEffect(summary)(yield* host.request({ action: "doctor", slug }))
    const { release, digest } = yield* readSigned(dir + "/release.json")
    if (
      row.id !== id || row.revision !== revision ||
      (row.pending && row.restoring !== (request.action === "repairRestore" ? request.ticket : ticket)) ||
      row.status !== "active" || row.digest !== digest ||
      app.image !== row.image || app.origin !== row.origin || release.image !== app.image ||
      release.manifest.id !== slug
    ) {
      return yield* Effect.fail("Refresh the active application before continuing.")
    }
    const stopped = yield* fs.exists(root + "/stopped")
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
    if (request.confirm !== slug) return yield* Effect.fail("Type the exact application name.")
    return yield* restoreApp(host, app, dir, row, request, ticket, stopped, progress)
  }
)
