/**
 * Local operator rehearsal. No HTTP clients or event streams are mounted here.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { metricCharts } from "../features/observability/model/metrics.ts"
import { bind } from "../lib/atomRegistry.ts"
import { previewActions } from "./actions.ts"
import { createWorld } from "./world/console.ts"

/**
 * Independent sample records for one preview tab.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function preview(scenario: string) {
  const world = createWorld(scenario)
  const { records, fixtures, now, minute, trace, runs } = world

  return bind("preview", "local", {
    list: (view) =>
      scenario === "loading"
        ? Effect.never
        : scenario === "error" || scenario === "offline"
        ? Effect.fail(scenario)
        : Effect.sync(() => {
          if (scenario === "empty") return []
          const items = [...records(view)]
          if (view.page === "errors") {
            return [
              ...items,
              ...records({ ...view, page: "traces", mode: "failures" }).map((row) => ({ ...row, section: "Failures" }))
            ]
          }
          if (view.page !== "metrics") return items

          const traces = records({ ...view, page: "traces" })
          const period = { "5m": 5, "15m": 15, "1h": 60, "6h": 360, "24h": 1440 }[view.since] * minute
          const logs = records({ ...view, page: "logs" }).filter((row) => Number(row.at) >= now - period)
          return [...items, ...metricCharts(traces, logs)]
        }),
    detail: ({ page, id }) => Effect.sync(() => {
      if (page === "applications") return world.workloads.map((item) => ({ ...item }))
      if (page === "machines" && id === "worker-1") {
        return runs.filter((run) => run.job === "Verify checksums").slice(0, 30).map((run) => ({
          job: run.job,
          run: run.id,
          started: run.updated - 12000,
          finished: run.updated,
          generation: run.generation,
          outcome: run.status,
          active: false
        }))
      }
      if (page === "incidents" || page === "alerts") {
        return [{ at: now - 5 * minute, body: "Waiting for account authorization." }]
      }
      if (page === "schedules") {
        const schedule = fixtures.schedules.find((item) => item.id === id)

        return runs.filter((run) => run.job === schedule?.job && run.app === schedule?.app).map((run) => ({
          run: run.id,
          submittedAt: run.updated - minute,
          revision: 1
        }))
      }
      if (page === "ai-access") {
        return [
          {
            app: "b394fa28-c785-448d-a928-2069b6251a00",
            name: "Journal",
            role: "summarization",
            title: "Summarize entries",
            modes: ["text"],
            streaming: false,
            tools: false
          },
          {
            app: "b394fa28-c785-448d-a928-2069b6251a00",
            name: "Journal",
            role: "classification",
            title: "Suggest tags",
            modes: ["structured"],
            streaming: false,
            tools: false
          }
        ]
      }
      if (page === "agent-runs") {
        return [
          { kind: "Start", created: now - 2 * minute },
          { kind: "Tool call", operation: "Search documents", created: now - minute },
          { kind: "Generation", operation: "Summarize results", created: now - 20000 }
        ]
      }
      if (page === "accounts") return fixtures.bindings.filter((item) => item.connection === id)
      if (page === "webhooks") return [{ id: "delivery-1", state: "failed", name: "Issue updated" }]
      if (page === "events") return [{ subscriber: "Search index", state: "Delivered" }]
      if (page === "runs" || page === "queues") {
        return [
          { name: "Started", at: now - 4 * minute, trace },
          { name: "Read account", at: now - 3 * minute },
          { name: runs.find((run) => run.id === id)?.status, at: now - 2 * minute }
        ]
      }
      return []
    }),
    write: previewActions(world)
  })
}
