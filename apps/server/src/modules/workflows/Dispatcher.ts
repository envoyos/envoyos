/**
 * Application adapters for registered workflow steps.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { attemptSpan } from "@envoyos/database/TraceContext"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { SearchError } from "@envoyos/search/Providers"
import { rebuild } from "@envoyos/search/Rebuild"
import { state } from "@envoyos/search/Schema"
import { ProviderError, type StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { begin, type Outcome, perform, recover } from "@envoyos/workflows/Attempts"
import { echoInput, repairInput } from "@envoyos/workflows/Jobs"
import { recoverInstalled } from "@envoyos/workflows/Leases"
import { expire } from "@envoyos/workflows/Machines"
import { deliver, sweep } from "@envoyos/workflows/Queue"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { tick as schedules } from "@envoyos/workflows/Schedules"
import type { Run } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Cause, Effect, Schema } from "effect"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { rebuildSources } from "../workspace/InstalledSearch.ts"

const repair = Schema.is(repairInput)
const echo = Schema.is(echoInput)

const step = Effect.fnUntraced(
  function*(
    row: Run,
    apps: ReadonlyArray<string>,
    storage: StorageProvider["Service"]
  ): Effect.fn.Return<Outcome, unknown, Database> {
    if (row.job === "demo.echo" && echo(row.input)) {
      if (row.input.wait && !row.checkpoint) return { kind: "wait" }
      return { kind: "complete", output: { message: row.input.message } }
    }

    if (row.job === "report.generate" && row.target) {
      if (row.checkpoint) return { kind: "complete", output: row.checkpoint }
      const key = "workflows/" + row.id
      const bytes = new TextEncoder().encode(
        JSON.stringify({ resource: row.target, application: row.app, requestedAt: row.created })
      )
      yield* storage.put(storage.primary, key, bytes)
      return { kind: "approval", checkpoint: { location: storage.primary, key } }
    }

    if (row.job === "search.repair" && repair(row.input)) {
      const db = yield* Database
      const [current] = yield* db.select({ model: state.active }).from(state).where(eq(state.id, 1))
      const progress = yield* rebuild(yield* rebuildSources(apps), row.input.model ?? current?.model, 50, 5)
      return progress.phase === "complete"
        ? { kind: "complete", output: progress }
        : { kind: "batch", checkpoint: progress }
    }
    return { kind: "failure", reason: "InvalidJob", temporary: false }
  }
)

/**
 * Creates a runner callback that rechecks the attempt generation before work.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const execute = (config: ServerConfig, storage: StorageProvider["Service"]) =>
  Effect.fnUntraced(function*(id: RunId, generation: number, runner: string) {
    const apps = config.apps.map((app) => app.id)
    const row = yield* begin(id, generation, runner, apps)
    if (!row) return
    const work = step(row, apps, storage).pipe(
      Effect.catchIf(
        (e) =>
          (e instanceof SearchError && e.reason !== "Busy") ||
          (e instanceof ProviderError && e.reason !== "Unavailable"),
        (error) =>
          Effect.succeed(
            {
              kind: "failure",
              reason: error instanceof ProviderError ? "StorageRejected" : "SearchFailed",
              temporary: false
            } as const
          )
      )
    )
    yield* perform(row, apps, work).pipe(attemptSpan("Workflows.attempt", row.originatingSpan, row.app, generation))
  })

/**
 * Recovers expired work, processes schedules and dispatches available runs.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = Effect.fnUntraced(function*(config: ServerConfig) {
  const apps = config.apps.map((app) => app.id)
  yield* expire
  yield* recoverInstalled()
  yield* recover(apps)
  yield* sweep()
  const scheduled = yield* schedules(submitScheduled, apps).pipe(
    Effect.catch((error) => Effect.logError("Schedule submission failed", Cause.fail(error)))
  )
  const dispatched = yield* deliver(apps)

  return scheduled !== false || dispatched
})
