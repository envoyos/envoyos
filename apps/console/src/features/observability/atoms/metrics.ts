/**
 * The Metrics page: workspace traffic, worker capacity, sampled charts and app dashboards.
 * @stability unstable
 * @since 0.0.1
 */
import type { TimeWindow } from "@envoyos/protocol/Telemetry"
import { Clock, Effect, Result } from "effect"
import { Atom } from "effect/reactivity"

import { installedAtom } from "../../platform/atoms/applications.ts"
import { appMetricsPage, workspaceMetrics } from "../model/metricsPage.ts"
import { chartWindow } from "../model/window.ts"
import { deliveryAtom } from "./delivery.ts"
import { logsAtom } from "./logs.ts"
import { sampleAtom } from "./samples.ts"
import { fromSources } from "./sources.ts"
import { tracesAtom } from "./traces.ts"

function workspaceAtom(since: typeof TimeWindow.Type) {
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
        delivery: Result.getOrUndefined(delivered),
        window: chartWindow(since, yield* Clock.currentTimeMillis)
      })
    })
  )
}

function appAtom(since: typeof TimeWindow.Type, app: string) {
  const traces = tracesAtom({ since, app, mode: "all" })
  const logs = logsAtom({ since, app })
  const totals = sampleAtom("applications", since)

  return fromSources(
    [traces, logs, totals, installedAtom],
    Effect.fnUntraced(function*(get) {
      const [sampled, logged, counted, installed] = yield* Effect.all([
        get.result(traces),
        get.result(logs),
        get.result(totals),
        get.result(installedAtom)
      ], { concurrency: "unbounded", mode: "result" })
      if (Result.isFailure(sampled) && Result.isFailure(logged) && Result.isFailure(counted)) {
        return yield* Effect.fail(sampled.failure)
      }

      return appMetricsPage(app, {
        traces: Result.getOrUndefined(sampled),
        logs: Result.getOrUndefined(logged),
        totals: Result.getOrUndefined(counted),
        dashboard: Result.getOrUndefined(installed)?.find((item) => item.slug === app)?.dashboard,
        window: chartWindow(since, yield* Clock.currentTimeMillis)
      })
    })
  )
}

const metricsFamily = Atom.family((since: typeof TimeWindow.Type) =>
  Atom.family((app: string) => app ? appAtom(since, app) : workspaceAtom(since))
)

/**
 * The Metrics page for the window. `app` is a comma list of app slugs, or empty for the workspace. Each source loads
 * in parallel and a failed one is named in `unavailable`; the page fails only when every source failed.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function metricsAtom(since: typeof TimeWindow.Type, app: string | undefined) {
  return metricsFamily(since)(app ?? "")
}
