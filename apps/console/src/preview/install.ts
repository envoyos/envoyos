/**
 * Local operator rehearsal. No HTTP clients or event streams are mounted here.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Entry, View } from "../features/records/model/records.ts"
import type { Page } from "../features/shell/model/pages.ts"
import { bind } from "../lib/atomRegistry.ts"

/**
 * Independent sample records for one preview tab.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function preview(scenario: string) {
  const now = Date.now()
  const minute = 60000
  const jobs = [
    "Sync account",
    "Index documents",
    "Generate thumbnails",
    "Back up objects",
    "Refresh project metrics",
    "Verify checksums",
    "Deliver digest",
    "Archive activity"
  ]
  const apps = ["tide", "drive", "photos", "system", "analytics", "drive", "system", "tide"]
  const providers = ["Google", "GitHub", "PostHog", "Cloudflare", "Vercel"]
  const trace = "dc41d3b842e26f7f36bb4c63a5770d16"
  const runs = Array.from({ length: scenario === "large" ? 600 : 20 }, (_, i) => ({
    id: "run-" + (8241 - i),
    job: jobs[i % 8],
    app: apps[i % 8],
    status: i === 0 ? "failed" : i === 1 ? "running" : i === 2 ? "queued" : "completed",
    updated: now - (i * i + 2) * minute,
    version: 3,
    generation: 1,
    progress: i === 1 ? 64 : i === 2 ? 0 : 100,
    trace,
    ...(i === 0 ? { failure: "Google authorization expired. Reconnect the Personal account before retrying." } : {})
  }))
  const panels = [
    ["health", "API latency", "P95 (ms)", 84],
    ["infrastructure", "Memory", "Used (GB)", 3.7],
    ["database", "PostgreSQL", "Connections", 8],
    ["workflows", "Queue", "Waiting", 1],
    ["storage", "Storage", "Stored (GB)", 12.4],
    ["errors", "Errors", "Requests", 3]
  ] as const
  const samples = panels.map(([id, name, unit, value], i) => ({
    id,
    name,
    scope: "installation",
    freshness: scenario === "stale" ? "stale" : scenario === "partial" && i % 2 ? "unavailable" : "current",
    collectedAt: now - (scenario === "stale" ? 45 * minute : 15000),
    readings: Array.from({ length: 32 }, (_, step) => {
      const n = 31 - step
      if (id === "errors") return n === 0 ? value : n % 9 === 0 ? 2 : 0
      if (id === "storage") return Number((value - Math.floor(n / 4) * 0.25).toFixed(2))
      const scale = 1 + Math.sin(n * (i + 1) * 0.5) * 0.2 + Math.sin(n * 2.3) * 0.12
      return id === "workflows" ? 1 + n % 4 : Number((value * scale).toFixed(id === "infrastructure" ? 1 : 0))
    }),
    values: { [unit]: value }
  }))
  const fixtures: Record<Page, Array<Entry>> = {
    overview: samples,
    inbox: ["Account sync failed", "Review Drive access", "Weekly backup verified", "Index rebuilt"].map((
      title,
      i
    ) => ({
      id: "notice-" + i,
      title,
      app: apps[i],
      updated: now - (i + 1) * minute * 13,
      status: i < 2 ? "Unread" : "Read",
      resource: { type: "run", id: runs[i]?.id }
    })),
    activity: [],
    applications: ["Tide", "Drive", "Photos", "Analytics"].map((name) => ({
      name,
      id: name.toLowerCase(),
      version: "0.0.1",
      status: "Active",
      host: name.toLowerCase() + ".envoyos.xyz",
      capabilities: ["web", "jobs", "search"]
    })),
    deployments: [
      { name: "Production", version: "0.0.1", revision: "04dcfb6", status: "Active", updated: now - 3600000 },
      { name: "Previous release", revision: "23b22b7", version: "0.0.1", status: "Archived" }
    ],
    machines: [
      { name: "vps-primary", id: "worker-1", online: true, capacity: 4, heartbeat: now - 2400, draining: false },
      { name: "Home server", id: "worker-2", online: false, capacity: 2, heartbeat: now - 5400000 }
    ],
    infrastructure: samples,
    database: [
      { name: "Active connections", value: 8 },
      { name: "Waiting locks", value: 0 },
      { name: "Pool limit", value: 20 },
      { name: "Database size", value: "1.8 GB" }
    ],
    workflows: jobs.map((name, i) => ({ name, app: apps[i], concurrency: 3, version: 3, attempts: 5 })),
    runs,
    queues: [],
    schedules: jobs.slice(0, 5).map((job, i) => ({
      job,
      id: "schedule-" + i,
      app: apps[i],
      revision: 1,
      nextAt: now + minute * 15 * (i + 1),
      paused: i === 4,
      timezone: "Asia/Kolkata"
    })),
    events: ["account.expired", "document.indexed", "object.created", "backup.verified", "report.ready"].map((
      name,
      i
    ) => ({ name, id: "event-" + i, app: apps[i], occurred: now - (2 + i * 4) * minute, trace })),
    approvals: [{
      id: "approval-1",
      job: "Export project report",
      app: "analytics",
      status: "Pending",
      expires: now + 3600000
    }],
    storage: apps.slice(0, 4).map((app, i) => ({ app, objects: [212, 319, 1482, 41][i], bytes: (i + 1) * 1345210900 })),
    uploads: [{ id: "upload-32", name: "Archive.zip", bytes: 412000000, app: "drive", state: "pending" }],
    cache: [{ name: "Hits", value: 24361 }, { name: "Misses", value: 106 }, { name: "Evictions", value: 5 }],
    search: [
      { name: "activeModel", value: "fixture-v1" },
      { name: "Documents", value: 1496 },
      { name: "Indexed", value: 1496 }
    ],
    backups: Array.from({ length: 7 }, (_, i) => ({
      id: "snapshot-" + i,
      name: "Daily backup",
      state: "Verified",
      started: now - (i + 1) * 86400000,
      bytes: 3198485555
    })),
    models: [
      { name: "Claude", provider: "Claude", status: "Active" },
      { name: "Default", provider: "OpenAI", status: "Active" },
      { name: "Research", provider: "Anthropic", status: "Active" }
    ],
    agents: [
      { id: "research", name: "Research assistant", app: "tide", status: "Active" },
      { id: "curator", name: "Document curator", app: "drive", status: "Active" }
    ],
    "agent-runs": [{
      agent: "research",
      name: "Summarize weekly activity",
      app: "tide",
      status: "running",
      id: "agent-13",
      calls: 6
    }],
    mcp: [{ name: "Local editor", id: "editor", section: "Sessions", status: "Connected" }],
    usage: apps.slice(0, 3).map((app, i) => ({ app, requests: 320 - i * 51, tokens: 93481 - i * 15000 })),
    budgets: [{ name: "Monthly limit", limit: 25000000, period: "month" }],
    accounts: providers.map((provider, i) => ({
      provider,
      id: "account-" + i,
      label: i === 0 ? "Personal" : provider,
      health: i === 0 ? "Expired" : "Connected",
      checked: now - 20 * minute,
      scopes: ["read"]
    })),
    bindings: providers.map((provider, i) => ({
      app: apps[i],
      provider,
      id: "binding-" + i,
      connection: "account-" + i,
      active: true,
      revision: 1
    })),
    integrations: ["List messages", "Read file", "List projects", "Read analytics"].map((name, i) => ({
      name,
      provider: providers[i],
      risk: "Read"
    })),
    executions: [{ name: "List messages", app: "tide", provider: "Google", status: "failed", trace }],
    webhooks: [{ name: "Repository events", provider: "GitHub", status: "Active", id: "hook-1" }],
    notifications: [{ name: "Personal email", kind: "email", status: "Verified", id: "email" }],
    logs: runs.map((run, i) => ({
      id: String(i),
      operation: run.job,
      app: run.app,
      at: run.updated,
      outcome: run.status === "failed" ? "error" : i % 6 === 0 ? "warning" : "info",
      trace
    })),
    traces: ["Sync account", "Resolve grant", "Read account", "Fetch messages", "Publish event"].map((
      operation,
      i
    ) => ({
      id: String(i),
      operation,
      app: "tide",
      trace,
      span: "span-" + i,
      parent: i ? "span-0" : null,
      durationMs: [1260, 14, 28, 1120, 42][i],
      at: now - 180000 + [0, 1, 16, 48, 1180][i]!,
      database: i === 2 ? { count: 3, totalMs: 19, maxMs: 12, failed: 0 } : null,
      outcome: i === 3 ? "failed" : "completed"
    })),
    metrics: samples,
    errors: [{ name: "Authorization expired", app: "tide", count: 3, trace }],
    incidents: [{
      id: "incident-12",
      rule: "Account sync failed",
      app: "tide",
      severity: "high",
      started: now - 7 * minute,
      trace
    }],
    alerts: [],
    guests: [{
      name: "Demo reviewer",
      id: "demo-1",
      role: "viewer",
      guest: "reviewer",
      app: "drive",
      expires: now + 86400000
    }],
    shares: [{ name: "Project notes", id: "share-1", app: "drive", audience: "link", uses: 3, actions: ["preview"] }],
    sessions: [{ name: "Owner", kind: "owner", verified: now - minute, expires: now + 86400000 }],
    devices: [{ name: "MacBook", id: "device-1", kind: "terminal", lastUse: now - minute, app: "system" }],
    credentials: [{ service: "Google", purpose: "OAuth", version: "2" }],
    audit: [{ action: "device.approve", decision: "Allowed", at: now - 33 * minute, trace }],
    settings: [{ name: "Default delivery", preference: "Immediate" }]
  }

  const records = ({ page, id, mode, level, since }: View) => {
    if (page === "logs" && level) {
      return fixtures.logs.filter((row) => level === "info" || row.outcome === "error" || row.outcome === level)
    }
    const period = { "5m": 5, "15m": 15, "1h": 60, "6h": 360, "24h": 1440 }[since] * minute
    if (page === "traces" && id !== trace) {
      const roots: Array<Entry> = Array.from({ length: scenario === "large" ? 100 : 40 }, (_, index) => ({
        id: String(index),
        trace: trace.slice(0, -3) + index.toString(16).padStart(3, "0"),
        app: apps[index % 8],
        operation: jobs[index % 8],
        outcome: index % 7 === 0 ? "failed" : "completed",
        durationMs: 1030 + (index * 833) % 3200,
        at: now - Math.floor((index + 1) * period / (scenario === "large" ? 101 : 41))
      }))
      if (id) {
        const root = roots.find((row) => row.trace === id)
        if (!root) return []
        const factor = Number(root.durationMs) / 1260
        return fixtures.traces.map((row, i) => ({
          ...row,
          trace: id,
          app: root.app,
          operation: i === 0 ? root.operation : row.operation,
          at: Number(root.at) + Math.round((Number(row.at) - now + 180000) * factor),
          durationMs: Math.round(Number(row.durationMs) * factor),
          outcome: i === 0 || i === 3 ? root.outcome : "completed"
        }))
      }
      return mode === "failures" ? roots.filter((row) => row.outcome === "failed") : roots
    }

    if (page === "overview") return [...samples, ...runs.slice(0, 8).map((item) => ({ ...item, section: "Runs" }))]
    if (page === "queues") return runs.filter((run) => ["queued", "running"].includes(run.status))
    if (page === "alerts") return fixtures.incidents
    if (page === "activity") return fixtures.events
    return fixtures[page]
  }

  if (scenario === "large") {
    for (
      const page of [
        "inbox",
        "audit",
        "events",
        "devices",
        "accounts",
        "uploads",
        "integrations",
        "applications",
        "schedules",
        "workflows",
        "agents",
        "webhooks",
        "guests",
        "storage",
        "shares"
      ] as const
    ) {
      const examples = fixtures[page]
      if (!examples.length) continue

      fixtures[page] = Array.from({ length: 120 }, (_, i) => {
        const item = examples[i % examples.length]!

        return { ...item, id: page + "-" + i, ...(item.name ? { name: item.name + " " + (i + 1) } : {}) }
      })
    }
  }

  return bind("preview", "local", {
    list: (view) =>
      scenario === "loading"
        ? Effect.never
        : scenario === "error" || scenario === "offline"
        ? Effect.fail(scenario)
        : Effect.sync(() => scenario === "empty" ? [] : [...records(view)]),
    detail: ({ page, id }) => Effect.sync(() => {
      if (page === "incidents" || page === "alerts") {
        return [{ at: now - 5 * minute, body: "Waiting for account authorization." }]
      }
      if (page === "accounts") return fixtures.bindings.filter((item) => item.connection === id)
      if (page === "webhooks") return [{ id: "delivery-1", state: "failed", name: "Issue updated" }]
      if (page === "events" || page === "activity") return [{ subscriber: "Search index", state: "Delivered" }]
      if (page === "runs" || page === "queues") {
        return [
          { name: "Started", at: now - 4 * minute, trace },
          { name: "Read account", at: now - 3 * minute },
          { name: runs.find((run) => run.id === id)?.status, at: now - 2 * minute }
        ]
      }
      return []
    }),
    write: (action) => ({ row, value }) => Effect.sync(() => {
      if (action === "previewReplay") return ["Search index"]
      const item = Object.values(fixtures).flat().find((entry) => entry === row || entry.id && entry.id === row.id)
      if (action === "readAll") fixtures.inbox.forEach((message) => Object.assign(message, { status: "Read" }))
      if (action === "budget") fixtures.budgets = [{ name: "Monthly limit", limit: Number(value) }]
      if (action === "quiet" || action === "clear") {
        fixtures.settings = [{ name: "Quiet hours", preference: action === "quiet" ? value : "Off" }]
      }
      if (action === "trigger") {
        runs.unshift({
          ...runs[1]!,
          id: crypto.randomUUID(),
          job: String(row.job),
          status: "queued",
          updated: Date.now()
        })
      }
      if (!item) return
      const changes: Record<string, Entry> = {
        retry: { status: "completed", failure: null, updated: Date.now() },
        cancel: { status: "cancelled" },
        pause: { paused: true },
        resume: { paused: false },
        drain: { draining: true },
        enable: { draining: false },
        approve: { status: "Approved" },
        reject: { status: "Rejected" },
        read: { status: "Read" },
        test: { health: "Connected" },
        reconnect: { health: "Connected", state: "active" },
        disconnect: { state: "disconnected", health: "Disconnected" },
        unbind: { active: false },
        acknowledge: { acknowledged: Date.now() },
        resolve: { resolved: Date.now() },
        silence: { silencedUntil: Date.now() + 3600000 },
        confirm: { confirmed: true },
        reset: { status: "Reset" },
        disable: { disabled: true, status: "Disabled" },
        stop: { status: "Cancelled" },
        close: { closed: true, status: "Closed" },
        replay: { status: "Replayed" },
        rebuild: { status: "Rebuilt" },
        trigger: { status: "Queued" }
      }
      Object.assign(item, changes[action] ?? { revoked: true })
    })
  })
}
