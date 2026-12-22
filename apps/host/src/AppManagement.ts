/**
 * Change access or retire an installation only after verifying its host state.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Schema } from "effect"

import { checkOrigin, detach, runCompose } from "./AppCompose.ts"
import { dropDatabase } from "./AppDatabase.ts"
import { forgetVersion } from "./AppImages.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { purgePoints } from "./AppPoints.ts"
import { route } from "./AppRoutes.ts"
import { start } from "./AppStartup.ts"
import { active, recover, root, summary } from "./AppState.ts"
import { HostPrecondition, HostStateInvalid, HostUsage, RecoveryRefused, ReviewChanged } from "./HostError.ts"

const unexpected = () => new HostStateInvalid({ message: "Unexpected application operator response." })

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

/**
 * Send a management action for an application to the operator.
 * @internal
 */
export const manageApplication = Effect.fn("Applications.manage")(
  function*(
    host: OperatorHost,
    action: "doctor" | "disable" | "enable" | "remove" | "lock" | "purge",
    slug: string,
    name: string | null = null,
    confirm = "",
    expected?: number
  ) {
    const fs = yield* FileSystem.FileSystem
    const result = yield* host.request({ action: "doctor", slug })
    const row = yield* Schema.decodeUnknownEffect(summary)(result).pipe(Effect.mapError(unexpected))
    const exists = (file: string) => fs.exists(file).pipe(Effect.mapError(() => unreadable(file)))
    const { id, status } = row
    if (expected !== undefined && row.revision !== expected) {
      return yield* new ReviewChanged({ message: "The installation changed. Refresh and review again." })
    }
    if (row.restoring && action !== "doctor") {
      return yield* new RecoveryRefused({ message: "Finish recovery first.", reason: "InProgress" })
    }
    let revision = row.revision
    yield* recover(host, row)
    const path = root(host) + "/" + id
    const current = (yield* active(path)) ?? (yield* active(path, "pending"))
    if (action === "doctor") {
      yield* Console.log(JSON.stringify(result, null, 2))
      if (current && status === "active") yield* checkOrigin(current.app)
      return
    }
    if (
      current && (current.app.id !== id || current.app.slug !== slug || current.app.project !== host.project ||
        !!current.app.managed !== host.managed)
    ) return yield* new HostStateInvalid({ message: "Wrong deployment for this installation." })
    if (!current && action !== "lock") {
      return yield* new HostUsage({ message: "Use the manager that installed this app." })
    }
    if (action === "remove" && status !== "disabled" && status !== "removed") {
      return yield* new HostPrecondition({
        message: "Disable the application before removing it.",
        next: "Disable the application."
      })
    }
    if (current?.app.managed && (action === "remove" || action === "disable")) {
      yield* route(host, current.app, false)
    }
    if (action === "purge") {
      if (!id || id !== confirm || status !== "removed" || !(yield* exists(path))) {
        return yield* new HostPrecondition({
          message: "Remove the installation first and pass --confirm <installation UUID> from its operator directory.",
          next: "Remove the installation."
        })
      }
      if (row.cleanupPending) {
        return yield* new HostPrecondition({
          message: "Search deletions are still pending. Check the external index and retry purge.",
          next: "Wait for search cleanup, then retry purge."
        })
      }
      if (current?.app.managed) {
        yield* route(host, current.app, false)
        yield* forgetVersion(current.dir, current.app)
      }
      if (current && !current.app.manual && !current.app.static) yield* purgePoints(host, current.app)
      if (yield* exists(path + "/postgres")) {
        if (current) yield* runCompose(current.dir, current.app, "down")
        const postgres = yield* host.postgres
        if (current) yield* detach(postgres, current.app)
        yield* dropDatabase(postgres, id)
      } else if (!current?.app.static) {
        yield* Console.log("Delete the external database and application in your own hosting environment.")
      }
    }
    if (action === "enable" && status !== "disabled") {
      return yield* new HostUsage({ message: "Enable a disabled app only." })
    }
    if (action === "enable" && current) {
      if (!current.app.manual) yield* start(host, current.dir, current.app)
      yield* checkOrigin(current.app).pipe(
        Effect.tapError(() =>
          current.app.static
            ? route(host, current.app, false)
            : current.app.manual
            ? Effect.void
            : Effect.asVoid(runCompose(current.dir, current.app, "stop"))
        )
      )
      if (!row.healthy) {
        const result = yield* host.request({ action: "health", slug, revision, healthy: true })
        revision = (yield* Schema.decodeUnknownEffect(summary)(result).pipe(Effect.mapError(unexpected))).revision
      }
    }
    const changed = (action === "disable" && status === "disabled") || (action === "remove" && status === "removed")
      ? result
      : yield* host.request({
        action,
        slug,
        revision,
        ...action === "purge" ? { id } : {},
        ...action === "lock" ? { name } : {}
      })
    if (action === "purge") {
      yield* fs.remove(path, { recursive: true }).pipe(
        Effect.mapError(() =>
          new HostStateInvalid({ message: "Cannot remove " + path + " in the installation directory.", file: path })
        )
      )
    }
    if (current && !current.app.static && (action === "disable" || action === "remove")) {
      if (current.app.manual) {
        yield* Console.log("Access revoked. Stop the manual deployment in your hosting environment.")
      } else yield* runCompose(current.dir, current.app, action === "disable" ? "stop" : "down")
    }
    yield* Console.log(JSON.stringify(changed, null, 2))
  }
)
