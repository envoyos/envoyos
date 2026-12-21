/**
 * Local operator rehearsal. No HTTP clients or event streams are mounted here.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { Atom } from "effect/reactivity"
import { toolPreview } from "./world/toolPreview.ts"

import { appMetrics } from "../features/observability/model/dashboard.ts"
import { metricCharts } from "../features/observability/model/metrics.ts"
import { bind } from "../lib/atomRegistry.ts"
import { pageSizes } from "../lib/records.ts"
import { previewActions, previewHostSettings } from "./actions.ts"
import { createWorld } from "./world/console.ts"
import { previewHost } from "./world/host.ts"
import { dashboards } from "./world/installed.ts"
import { searchPreview } from "./world/search.ts"

/**
 * Independent sample records for one preview tab.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function preview(scenario: string) {
  const world = createWorld(scenario)
  const { records, fixtures, now, minute, trace, runs } = world

  const delay = Effect.delay(300)
  const actions = previewActions(world)
  const pages = ["accounts", "bindings", "integrations", "executions"]
  const empty = scenario === "empty"
  if (empty) {
    fixtures.accounts = []
    fixtures.bindings = []
    fixtures.executions = []
  }
  const tools = toolPreview(fixtures, empty)
  const revision = Atom.make(0).pipe(Atom.keepAlive)
  // The header's Refresh reloads every mounted read, as the live invalidation does.
  const reload = Atom.make(0).pipe(Atom.keepAlive)

  // "refresh" answers each read once and fails every later one, like a network blip after the first load.
  const served = new Set<string>()
  const failRefresh = (kind: string, view: object) => <A>(read: Effect.Effect<A, unknown>) => {
    if (scenario !== "refresh") return read

    const key = kind + JSON.stringify(view)

    return Effect.suspend(() => {
      if (served.has(key)) return Effect.fail("refresh")

      served.add(key)
      return read
    })
  }

  return bind("preview", "local", {
    list: (view, get) => {
      get(reload)
      if (pages.includes(view.page)) get(revision)
      return (scenario === "loading"
        ? Effect.never
        : scenario === "error" || scenario === "offline"
        ? Effect.fail(scenario)
        : Effect.sync(() => {
          if (empty && !pages.includes(view.page)) {
            return view.page === "automations" ? [{ apps: [], definitions: [], recent: [] }] : []
          }
          if (view.page === "inbox" && view.inbox) {
            const start = view.before ? fixtures.inbox.findIndex((row) => row.id === view.before) + 1 : 0
            const unread = fixtures.inbox.slice(start).filter((row) => row.status === "Unread")
            return view.inbox === "count" ? [{ count: unread.length }] : unread.slice(0, pageSizes.inbox)
          }
          const items = [...records(view)]
          if (view.page === "accounts") return items.map((item) => ({ ...item, environment: "production" }))
          if (view.page === "errors") {
            return [
              ...(view.app ? [] : items),
              ...records({ ...view, page: "traces", mode: "failures" }).map((row) => ({ ...row, section: "Failures" }))
            ]
          }
          if (view.page !== "metrics") return items

          const traces = records({ ...view, page: "traces", mode: "all" })
          const logs = records({ ...view, page: "logs" })
          const minutes = { "5m": 5, "15m": 15, "1h": 60, "6h": 360, "24h": 1440 }[view.since]
          const requests = Math.round(18324 * minutes / 60)
          const errors = Math.ceil(3 * minutes / 60)
          if (view.app) {
            const values: Record<string, number> = {}
            const traffic = [
              ["system", .25, 0],
              ["drive", .25, 1],
              ["tide", .25, 2],
              ["photos", .125, 0],
              ["analytics", .125, 0]
            ] as const
            for (const [app, share, failed] of traffic) {
              values[app + ".requests"] = Math.round(requests * share)
              values[app + ".errors"] = Math.round(errors * failed / 3)
            }
            return appMetrics(view.app, traces, scenario === "partial" ? undefined : logs, {
              scope: "axiom",
              freshness: scenario === "stale" ? "stale" : "current",
              values
            }, Object.hasOwn(dashboards, view.app) ? dashboards[view.app] : undefined)
          }
          const metrics = Object.entries({
            requests,
            server_errors: errors,
            p95_seconds: 0.084,
            Throughput: requests / (minutes * 60),
            "Error ratio": errors * 100 / requests,
            workflows_queued: 1,
            workflows_oldest_seconds: 12,
            machines_stale: 0,
            installed_jobs_running: 2,
            installed_jobs_capacity: 6,
            machines_slots: 8,
            machines_utilization_percent: 62.5
          }).map(([name, value], i) => ({
            name,
            value,
            scope: "axiom",
            freshness: scenario === "stale" ? "stale" : scenario === "partial" && i % 2 ? "unavailable" : "current"
          }))
          return [...metrics, {
            name: "Delivery",
            delivery: {
              provider: "axiom",
              errors: "internal",
              since: now - 1380 * minute,
              counts: {
                redacted_messages: 12,
                traces_exported: 8214,
                logs_exported: 41206,
                metrics_exported: 7210,
                errors_reported: 3,
                logs_dropped: scenario === "partial" ? 18 : 0
              },
              faults: []
            }
          }, ...metricCharts(traces, logs)]
        })).pipe(delay, failRefresh("list", view))
    },
    detail: (view, get) => {
      get(reload)

      return Effect.sync(() => {
        const { page, id, journalGeneration } = view

        if (page === "agents") {
          return [
            {
              id: "tide",
              name: "Tide",
              installed: true,
              tools: true,
              templates: [{
                name: "inbox-digest",
                description: "Summarize unread mail",
                instructions: "Group unread messages by sender and flag deadlines.",
                operations: ["google.gmail.messages.list"]
              }]
            },
            { id: "drive", name: "Drive", installed: true, tools: true, templates: [] }
          ]
        }
        if (page === "inbox") {
          return [
            { label: "Telegram", state: "sent", reason: "Accepted", at: now - minute },
            { label: "Email", state: "pending", reason: "Quiet hours", due: now + 42 * minute, at: now - minute }
          ]
        }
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
            scheduledAt: run.updated - minute - 850,
            delayMs: 850,
            status: run.status,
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
        if (page === "queues" && id === "policies") {
          return scenario === "empty" ? [] : fixtures.queues.map((row) => ({ ...row }))
        }
        if (page === "runs" && journalGeneration !== undefined) {
          const run = runs.find((item) => item.id === id)
          if (!run?.journaled) return []

          const uncertain = run.status === "reconciling"
          const step = { mode: "safe", state: "completed", attempts: 1, due: null }
          return [{
            generation: run.generation,
            status: run.status,
            journaled: true,
            nextRetry: null,
            canResume: uncertain,
            canCancel: uncertain,
            steps: [
              { ...step, name: "collect", updated: run.created },
              { ...step, name: "render", updated: run.created + 1000 },
              {
                ...step,
                mode: "external",
                name: "deliver",
                state: uncertain ? "uncertain" : run.status,
                updated: run.updated
              }
            ]
          }]
        }
        if (page === "runs" || page === "queues") {
          const run = runs.find((item) => item.id === id)
          if (!run) return []
          return [
            { name: "Submitted", at: run.created, trace },
            ...(run.job === "Sync account" ? [{ name: "Read account", at: run.created + 1000 }] : []),
            { status: run.status, at: run.updated }
          ]
        }
        return []
      }).pipe(delay, failRefresh("detail", view))
    },
    refresh: Atom.fn<void>()((_, get) => Effect.sync(() => get.set(reload, get(reload) + 1))),
    settingsPreview: {
      ...previewHostSettings(empty ? [] : fixtures.applications),
      connected: scenario !== "partial"
    },
    toolPreview: tools,
    searchPreview: searchPreview(scenario, () => fixtures.models),
    hostPreview: previewHost,
    write: (action) => (input, get) =>
      (tools.change(action, input.row, input.value, get) ?? actions(action)(input)).pipe(
        delay,
        Effect.tap(() => Effect.sync(() => {
          if (
            [
              "assignBinding",
              "importOpenApi",
              "authorizeApi",
              "saveToken",
              "connectPosthog",
              "connectGoogle",
              "connectWorkspace",
              "disconnect",
              "unbind",
              "runTool",
              "resumeTool",
              "decideOperation",
              "controlFlow"
            ].includes(action)
          ) get.set(revision, get(revision) + 1)
        }))
      )
  })
}
