/**
 * The Errors page: error counters, internal reports and failed traces.
 * @stability unstable
 * @since 0.0.1
 */
import type { TimeWindow } from "@envoyos/protocol/Telemetry"
import { Effect, Result } from "effect"
import { Atom } from "effect/reactivity"

import { type ErrorsPage, errorsPage } from "../model/errorsPage.ts"
import { deliveryAtom } from "./delivery.ts"
import { sampleAtom } from "./samples.ts"
import { fromSources } from "./sources.ts"
import { tracesAtom } from "./traces.ts"

function workspaceAtom(since: typeof TimeWindow.Type) {
  const summary = sampleAtom("errors", since)
  const failures = tracesAtom({ since, mode: "failures" })
  const health = deliveryAtom(since)

  return fromSources(
    [summary, failures, health],
    Effect.fnUntraced(function*(get) {
      const [counted, failed, reported] = yield* Effect.all([
        get.result(summary),
        get.result(failures),
        get.result(health)
      ], { concurrency: "unbounded", mode: "result" })
      if (Result.isFailure(counted) && Result.isFailure(failed) && Result.isFailure(reported)) {
        return yield* Effect.fail(counted.failure)
      }

      return errorsPage({
        summary: Result.getOrUndefined(counted),
        failures: Result.getOrUndefined(failed),
        delivery: Result.getOrUndefined(reported)
      })
    })
  )
}

// With an app filter only failed traces apply: counters and internal reports are workspace wide.
function appAtom(since: typeof TimeWindow.Type, app: string) {
  return Atom.mapResult(
    tracesAtom({ since, app, mode: "failures" }),
    (failures): ErrorsPage => ({ summaries: [], reported: [], failures, unavailable: [] })
  )
}

const errorsFamily = Atom.family((since: typeof TimeWindow.Type) =>
  Atom.family((app: string) => app ? appAtom(since, app) : workspaceAtom(since))
)

/**
 * The Errors page for the window. `app` is a comma list of app slugs, or empty for the workspace. Each source loads
 * in parallel and a failed one is named in `unavailable`; the page fails only when every source failed.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function errorsAtom(since: typeof TimeWindow.Type, app: string | undefined) {
  return errorsFamily(since)(app ?? "")
}
