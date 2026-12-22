/** The metrics page model built from the sources that loaded. */
import { assert, it } from "@effect/vitest"

import { workspaceMetrics } from "../../src/features/observability/model/metricsPage.ts"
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

it("builds the workspace page from the sources that loaded", () => {
  const page = workspaceMetrics({
    overview,
    workflows: undefined,
    traces: { rows: [span(1_000, "completed"), span(2_000, "error")], truncated: true },
    logs: undefined,
    delivery: undefined
  })

  assert.deepStrictEqual(page.unavailable, ["Worker capacity", "Delivery", "Logs"])
  assert.deepStrictEqual(
    page.charts.map(({ name, truncated }) => [name, truncated]),
    [
      ["Trace latency", true],
      ["Traces by outcome", true],
      ["Traces by application", true],
      ["Traces by operation", true]
    ]
  )
  assert.isTrue(page.truncated)
  assert.deepStrictEqual(
    page.traffic.filter(({ name }) => name === "Throughput" || name === "Error ratio").map(({ value }) => value),
    [10, 1]
  )
})

it("reports a complete read as not truncated", () => {
  const page = workspaceMetrics({
    overview,
    workflows: undefined,
    traces: { rows: [span(1_000, "completed")], truncated: false },
    logs: { rows: [], truncated: false },
    delivery: undefined
  })

  assert.isFalse(page.truncated)
  assert.isTrue(page.charts.every(({ truncated }) => !truncated))
})

it("dates a stale page by its oldest stale summary", () => {
  const sources = { traces: undefined, logs: undefined, delivery: undefined }
  const current = workspaceMetrics({ ...sources, overview, workflows: undefined })
  const stale = workspaceMetrics({
    ...sources,
    overview: { ...overview, freshness: "stale", collectedAt: 30_000 },
    workflows: { ...overview, panel: "workflows", freshness: "stale", collectedAt: 20_000, values: {} }
  })

  assert.deepStrictEqual([current.stale, current.sampledAt], [false, undefined])
  assert.deepStrictEqual([stale.stale, stale.sampledAt], [true, 20_000])
})
