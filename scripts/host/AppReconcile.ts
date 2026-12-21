/**
 * Restore application workloads after Core starts, updates or restores. The host agent owns steady-state health.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Schema } from "effect"
import { checkOrigin, Deployment, runCompose } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { route } from "./AppRoutes.ts"
import { start } from "./AppStartup.ts"
import { active, recover, root, summary } from "./AppState.ts"
import { writeText } from "./Installation.ts"

/** @internal */
export const reconcile = Effect.fn("Applications.reconcile")(function*(host: OperatorHost) {
  const fs = yield* FileSystem.FileSystem
  const rows = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(yield* host.request({ action: "list" }))
  yield* Effect.forEach(
    rows,
    Effect.fnUntraced(function*(row) {
      if (row.pending || row.restoring) return
      const path = root(host) + "/" + row.id
      yield* recover(host, row)
      const current = (yield* active(path)) ?? (row.status === "removed" ? yield* active(path, "pending") : undefined)
      if (!current) return
      if (row.status === "active" && (yield* fs.exists(path + "/stopped"))) {
        if (current.app.static) yield* route(host, current.app, false)
        return
      }

      if (current.app.static) {
        yield* route(host, current.app, row.status === "active")
      } else if (!current.app.manual) {
        const marker = path + "/observed"
        const postgres = row.status === "active" ? yield* host.postgres : ""
        const state = row.status + row.revision + postgres
        const observed = (yield* fs.exists(marker)) && (yield* fs.readFileString(marker)) === state
        if (!observed) {
          if (row.status === "active") {
            const started = yield* Effect.isSuccess(start(host, current.dir, current.app))
            if (!started) {
              if (row.healthy) {
                yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy: false })
              }
              return yield* Console.error("Could not start " + row.slug + ". Check Compose logs.")
            }
            const healthy = yield* Effect.isSuccess(checkOrigin(current.app))
            if (row.healthy !== healthy) {
              yield* host.request({ action: "health", slug: row.slug, revision: row.revision, healthy })
            }
          }
          if (row.status === "disabled" || row.status === "removed") {
            yield* runCompose(current.dir, current.app, row.status === "disabled" ? "stop" : "down")
          }
          yield* writeText(marker, state)
        }
      }
    }),
    { concurrency: 4, discard: true }
  )
})

/** @internal */
export const stopApplications = Effect.fn("Applications.stop")(function*(project: string) {
  const fs = yield* FileSystem.FileSystem
  const directory = "state/applications/" + project
  if (!(yield* fs.exists(directory))) return
  for (const id of yield* fs.readDirectory(directory)) {
    if (!Schema.is(Deployment.fields.id)(id)) continue
    const path = directory + "/" + id
    const current = (yield* active(path, "pending")) ?? (yield* active(path))
    if (!current || current.app.manual || current.app.static) continue
    yield* runCompose(current.dir, current.app, "stop")
    yield* fs.remove(path + "/observed", { force: true })
  }
})
