/**
 * The Errors page: error counters, internal reports and failed traces.
 * @stability unstable
 * @since 0.0.1
 */
import { delivery, panelSummary, records, type window } from "@envoyos/protocol/Telemetry"
import { Effect, Result, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { sampleAtom } from "../../../atoms/samples.ts"
import { type ErrorsPage, errorsPage } from "../model/errorsPage.ts"
import { deliveryAtom } from "./delivery.ts"
import { fromSources } from "./sources.ts"
import { tracesAtom } from "./traces.ts"

/**
 * The responses a preview fixture serves for the Errors page. A missing key stands for a failed read.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ErrorsFixture = Schema.Struct({
  summary: Schema.optionalKey(panelSummary),
  delivery: Schema.optionalKey(delivery),
  failures: Schema.optionalKey(records)
})

const decodeFixture = Schema.decodeUnknownEffect(ErrorsFixture)

const none = { source: "local", from: 0, to: 0, truncated: false, rows: [] }

function workspaceAtom(since: typeof window.Type) {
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
function appAtom(since: typeof window.Type, app: string) {
  return Atom.mapResult(
    tracesAtom({ since, app, mode: "failures" }),
    (failures): ErrorsPage => ({ summaries: [], reported: [], failures, unavailable: [] })
  )
}

const errorsFamily = Atom.family((since: typeof window.Type) =>
  Atom.family((app: string) =>
    previewQuery(
      app ? appAtom(since, app) : workspaceAtom(since),
      (preview, get): Effect.Effect<ErrorsPage, unknown> =>
        preview.list({ ...previewView("errors"), since, ...app ? { app } : {} }, get).pipe(
          // The empty scenario serves no fixture: every source loaded and found nothing.
          Effect.flatMap(([fixture]) => decodeFixture(fixture ?? { failures: none })),
          Effect.map((fixture) => {
            const failures = fixture.failures && {
              rows: fixture.failures.rows.map((row, index) => ({
                ...row,
                source: fixture.failures!.source,
                id: row.span ?? String(index)
              })),
              truncated: fixture.failures.truncated
            }

            return app
              ? { summaries: [], reported: [], failures: failures ?? { rows: [], truncated: false }, unavailable: [] }
              : errorsPage({ summary: fixture.summary, delivery: fixture.delivery, failures })
          })
        )
    )
  )
)

/**
 * The Errors page for the window. `app` is a comma list of app slugs, or empty for the workspace. Each source loads
 * in parallel and a failed one is named in `unavailable`; the page fails only when every source failed.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function errorsAtom(since: typeof window.Type, app: string | undefined) {
  return errorsFamily(since)(app ?? "")
}
