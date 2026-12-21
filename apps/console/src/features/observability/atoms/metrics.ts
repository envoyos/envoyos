/**
 * The Metrics page: workspace traffic, worker capacity, sampled charts and app dashboards.
 * @stability unstable
 * @since 0.0.1
 */
import { delivery, panelSummary, records, type window } from "@envoyos/protocol/Telemetry"
import { Dashboard } from "@envoyos/sdk/Manifest"
import { Effect, Result, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { sampleAtom } from "../../../atoms/samples.ts"
import { installationsAtom } from "../../platform/atoms/platform.ts"
import { appMetricsPage, type MetricsPage, workspaceMetrics } from "../model/metricsPage.ts"
import type { Signals } from "../model/signal.ts"
import { deliveryAtom } from "./delivery.ts"
import { logsAtom } from "./logs.ts"
import { fromSources } from "./sources.ts"
import { tracesAtom } from "./traces.ts"

/**
 * The responses a preview fixture serves for the Metrics page. A missing key stands for a failed read.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MetricsFixture = Schema.Struct({
  overview: Schema.optionalKey(panelSummary),
  workflows: Schema.optionalKey(panelSummary),
  totals: Schema.optionalKey(panelSummary),
  traces: Schema.optionalKey(records),
  logs: Schema.optionalKey(records),
  delivery: Schema.optionalKey(delivery),
  dashboard: Schema.optionalKey(Dashboard)
})

const decodeFixture = Schema.decodeUnknownEffect(MetricsFixture)

const none = { source: "local", from: 0, to: 0, truncated: false, rows: [] }

const signals = (response: typeof records.Type | undefined): Signals | undefined =>
  response && {
    rows: response.rows.map((row, index) => ({ ...row, source: response.source, id: String(index) })),
    truncated: response.truncated
  }

function workspaceAtom(since: typeof window.Type) {
  const overview = sampleAtom("overview", since)
  const workflows = sampleAtom("workflows", since)
  const traces = tracesAtom({ since, mode: "all" })
  const logs = logsAtom({ since })
  const health = deliveryAtom(since)

  return fromSources(
    [overview, workflows, traces, logs, health],
    Effect.fnUntraced(function*(get) {
      const [summary, capacity, sampled, logged, delivered] = yield* Effect.all([
        get.result(overview),
        get.result(workflows),
        get.result(traces),
        get.result(logs),
        get.result(health)
      ], { concurrency: "unbounded", mode: "result" })
      if (
        Result.isFailure(summary) && Result.isFailure(capacity) && Result.isFailure(sampled) &&
        Result.isFailure(logged) && Result.isFailure(delivered)
      ) {
        return yield* Effect.fail(summary.failure)
      }

      return workspaceMetrics({
        overview: Result.getOrUndefined(summary),
        workflows: Result.getOrUndefined(capacity),
        traces: Result.getOrUndefined(sampled),
        logs: Result.getOrUndefined(logged),
        delivery: Result.getOrUndefined(delivered)
      })
    })
  )
}

function appAtom(since: typeof window.Type, app: string) {
  const traces = tracesAtom({ since, app, mode: "all" })
  const logs = logsAtom({ since, app })
  const totals = sampleAtom("applications", since)

  return fromSources(
    [traces, logs, totals, installationsAtom],
    Effect.fnUntraced(function*(get) {
      const [sampled, logged, counted, installed] = yield* Effect.all([
        get.result(traces),
        get.result(logs),
        get.result(totals),
        get.result(installationsAtom)
      ], { concurrency: "unbounded", mode: "result" })
      if (Result.isFailure(sampled) && Result.isFailure(logged) && Result.isFailure(counted)) {
        return yield* Effect.fail(sampled.failure)
      }

      return appMetricsPage(app, {
        traces: Result.getOrUndefined(sampled),
        logs: Result.getOrUndefined(logged),
        totals: Result.getOrUndefined(counted),
        dashboard: Result.getOrUndefined(installed)?.find((item) => item.slug === app)?.dashboard
      })
    })
  )
}

const metricsFamily = Atom.family((since: typeof window.Type) =>
  Atom.family((app: string) =>
    previewQuery(
      app ? appAtom(since, app) : workspaceAtom(since),
      (preview, get): Effect.Effect<MetricsPage, unknown> =>
        preview.list({ ...previewView("metrics"), since, ...app ? { app } : {} }, get).pipe(
          // The empty scenario serves no fixture: every source loaded and found nothing.
          Effect.flatMap(([fixture]) => decodeFixture(fixture ?? { traces: none, logs: none })),
          Effect.map((fixture) =>
            app
              ? appMetricsPage(app, {
                traces: signals(fixture.traces),
                logs: signals(fixture.logs),
                totals: fixture.totals,
                dashboard: fixture.dashboard
              })
              : workspaceMetrics({
                overview: fixture.overview,
                workflows: fixture.workflows,
                traces: signals(fixture.traces),
                logs: signals(fixture.logs),
                delivery: fixture.delivery
              })
          )
        )
    )
  )
)

/**
 * The Metrics page for the window. `app` is a comma list of app slugs, or empty for the workspace. Each source loads
 * in parallel and a failed one is named in `unavailable`; the page fails only when every source failed.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function metricsAtom(since: typeof window.Type, app: string | undefined) {
  return metricsFamily(since)(app ?? "")
}
