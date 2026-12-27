/** The metrics page model built from the sources that loaded. */
import { assert, it } from "@effect/vitest"

import { appMetricsPage, workspaceMetrics } from "../../src/features/observability/model/metricsPage.ts"
import type { Signal } from "../../src/features/observability/model/signal.ts"

const span = (at: number, outcome: string): Signal => ({
  id: String(at),
  source: "local",
  at,
  app: "tide",
  operation: "GET /status",
  trace: null,
  span: null,
  parent: null,
  durationMs: 20,
  outcome,
  database: null
})

const overview = {
  panel: "overview",
  scope: "axiom",
  from: 0,
  to: 60_000,
  freshness: "current",
  collectedAt: 60_000,
  values: { requests: 600, server_errors: 6 }
} as const

const window = { from: 0, to: 60_000 }

it("builds the workspace page from the sources that loaded", () => {
  const page = workspaceMetrics({
    overview,
    workflows: undefined,
    traces: { rows: [span(1_000, "completed"), span(2_000, "error")], truncated: true },
    logs: undefined,
    delivery: undefined,
    window
  })

  assert.deepStrictEqual(page.unavailable, ["Worker capacity", "Delivery", "Logs"])
  assert.deepStrictEqual(
    page.charts.map(({ name, truncated }) => [name, truncated]),
    [
      ["Trace duration", true],
      ["Traces by outcome", true],
      ["Traces by application", true],
      ["Traces by operation", true]
    ]
  )
  assert.isTrue(page.truncated)
  assert.deepStrictEqual(
    page.traffic.filter(({ name }) => name === "Throughput" || name === "Error ratio").map(({ value }) => value),
    [600, 1]
  )
})

it("reports a complete read as not truncated", () => {
  const page = workspaceMetrics({
    overview,
    workflows: undefined,
    traces: { rows: [span(1_000, "completed")], truncated: false },
    logs: { rows: [], truncated: false },
    delivery: undefined,
    window
  })

  assert.isFalse(page.truncated)
  assert.isTrue(page.charts.every(({ truncated }) => !truncated))
})

it("dates a stale page by its oldest stale summary", () => {
  const sources = { traces: undefined, logs: undefined, delivery: undefined, window }
  const current = workspaceMetrics({ ...sources, overview, workflows: undefined })
  const stale = workspaceMetrics({
    ...sources,
    overview: { ...overview, freshness: "stale", collectedAt: 30_000 },
    workflows: { ...overview, panel: "workflows", freshness: "stale", collectedAt: 20_000, values: {} }
  })

  assert.deepStrictEqual([current.stale, current.sampledAt], [false, undefined])
  assert.deepStrictEqual([stale.stale, stale.sampledAt], [true, 20_000])
})

it("charts the whole window, so a quiet stretch counts zero and has no duration", () => {
  const { charts } = workspaceMetrics({
    overview,
    workflows: undefined,
    traces: { rows: [span(31_000, "completed"), span(59_000, "error")], truncated: false },
    logs: undefined,
    delivery: undefined,
    window
  })
  const [duration, outcomes] = charts

  assert.strictEqual(outcomes!.times[0], 0)
  assert.deepStrictEqual(outcomes!.series.map(({ name, total }) => [name, total]), [["completed", 1], ["error", 1]])
  assert.strictEqual(outcomes!.series[0]!.values[0], 0)
  assert.isNull(duration!.series[0]!.values[0])
  assert.strictEqual(duration!.series[0]!.total, 20)
})

it("keeps an app's own chart when nothing matched it, so the page can say there is no data", () => {
  const page = appMetricsPage("tide", {
    traces: { rows: [span(1_000, "completed")], truncated: false },
    logs: { rows: [], truncated: false },
    totals: undefined,
    dashboard: [{ name: "Archive activity", display: "chart", metric: "traces", operation: "Archive activity" }],
    window
  })

  assert.deepStrictEqual(page.panels.map(({ count, name }) => [name, count]), [["Archive activity", 0]])
})
