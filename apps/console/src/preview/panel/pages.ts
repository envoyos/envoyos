/**
 * Every Console page for the panel's Go to list and the route test: one entry per page definition, grouped by
 * navigation section, plus each record page the world has a record for, the pages to review as another session and
 * the not-found states.
 *
 * Each domain keeps its own block in `records` and `hints`. Add a record page by giving its page key a builder.
 * @stability unstable
 * @since 0.0.1
 */
import type { Page as PreviewPage, PageList } from "@envoyos/preview/Pages"

import { groups, type Page, pageDefinitions } from "../../features/shell/model/pages.ts"
import { previewId } from "../ids.ts"
import type { World } from "../world/World.ts"

const pathOf = (page: Page) => pageDefinitions[page].path ?? "/" + page

// The record pages of each page key, built from the world so they always open a record that exists.
const records: Partial<Record<Page, (world: World) => ReadonlyArray<PreviewPage>>> = {
  // Domain A: platform, settings and overview
  applications: (world) =>
    world.platform.installed.slice(0, 1).flatMap((app) =>
      ["", "/deployments", "/intelligence", "/connections", "/settings"].map((tab) => ({
        label: app.name + (tab ? ": " + tab.slice(1) : ""),
        path: "/applications/" + app.slug + tab
      }))
    ),
  notifications: () => [{ label: "Add an email channel", path: "/notifications?add=email" }],
  machines: (world) =>
    world.platform.machines.slice(0, 1).map((machine) => ({ label: machine.label, path: "/machines/" + machine.id })),

  // Domain B: execution, activity, access and data
  runs: (world) => {
    const { runs } = world.execution
    const picks = [
      ["Failed run", runs.find((run) => run.status === "failed")],
      ["Run waiting on its journal", runs.find((run) => run.status === "reconciling")],
      ["Running run", runs.find((run) => run.status === "running")]
    ] as const

    return picks.flatMap(([label, run]) => run ? [{ label, path: "/runs/" + run.id }] : [])
  },
  workflows: (world) =>
    world.execution.jobs.slice(0, 1).map((job) => ({
      label: "Workflow " + job.name,
      path: "/workflows/" + job.app + "/" + job.name
    })),
  schedules: (world) =>
    world.execution.schedules.slice(0, 1).map((schedule) => ({
      label: "Schedule of " + schedule.job,
      path: "/schedules/" + schedule.id
    })),
  devices: (world) =>
    world.access.devices.slice(0, 1).map((device) => ({
      label: "Device " + device.name,
      path: "/devices/" + device.id
    })),
  storage: (world) =>
    world.data.allocations.slice(0, 1).map((allocation) => ({
      label: "Storage of " + allocation.app,
      path: "/storage/" + allocation.id
    })),

  // Domain C: observability, intelligence and connections
  // Observability: a failed trace and a fast one.
  traces: (world) =>
    world.observability.spans.filter((span) => span.parent === null).slice(0, 2).map((root) => ({
      label: "Trace: " + root.operation,
      path: "/traces/" + root.trace
    })),
  // Intelligence
  "agent-runs": (world) =>
    world.intelligence.agents.runs.slice(0, 3).map((run) => ({
      label: "Agent run: " + run.status.replaceAll("_", " "),
      path: "/agent-runs/" + run.id
    })),
  mcp: (world) =>
    world.intelligence.mcp.requests.slice(0, 1).map((request) => ({
      label: "MCP consent for " + request.name,
      path: "/mcp?authorize=" + request.request
    })),
  // Connections
  accounts: (world) =>
    world.connections.accounts.slice(0, 2).map((account) => ({
      label: "Account: " + account.label,
      path: "/accounts/" + account.id
    })),
  bindings: (world) =>
    world.connections.bindings.slice(0, 1).map((binding) => ({
      label: "App access: " +
        (world.cast.platform.apps.find((app) => app.id === binding.app)?.name ?? binding.app) + " " + binding.slot,
      path: "/bindings/" + binding.id
    })),
  webhooks: (world) =>
    world.connections.webhooks.slice(0, 2).map((webhook) => ({
      label: "Webhook: " + webhook.label,
      path: "/webhooks/" + webhook.id
    }))
}

// The state each page is best reviewed in, and where the panel sets it.
const hints: Partial<Record<Page, string>> = {
  // Domain A: platform, settings and overview
  overview: "Setup opens every state of the setup reminder. Typical household shows every card.",
  applications: "Typical household lists Tide and four workers. Heavy lists 30.",
  machines: "Typical household has one online and one offline machine. Platform pairs, drains and revokes them.",
  settings: "Platform moves the domain through each stage. The stale owner session asks you to confirm.",
  notifications:
    "Add email opens the address and code steps. Settings sets the Telegram link and makes verification codes wrong.",
  services: "Setup opens every state of the services. Platform takes the host offline or away.",
  updates: "Platform sets the release and arms the update failure. Typical household has a Drive update waiting.",

  // Domain B: execution, activity, access and data
  runs:
    "Typical household has a failed, a running and a reconciling run. Heavy pages 10,000. Execution sets any state.",
  queues: "Execution backs a queue up or drains it.",
  approvals: "Typical household has one waiting. Execution sends a new one.",
  schedules: "Execution pauses, resumes or skips a schedule.",
  events: "Typical household has a failed and a quarantined delivery. Heavy pages 2,000.",
  inbox: "Activity sends normal and urgent notifications.",
  guests: "Typical household has two guests, one waiting for approval and one unclaimed invitation.",
  backups: "Typical household reports a passing backup. Data fails it or restores a point.",
  storage: "Data fills an app's storage near its quota.",
  uploads: "Data pauses, resumes and completes uploads.",
  retention: "Data makes the saved revision stale, so Save shows the conflict.",
  search: "Data rebuilds the index and builds a new model.",

  // Domain C: observability, intelligence and connections
  // Observability
  logs: "Write log lines from the Monitoring section; they arrive through the live stream.",
  metrics: "Set delivery to degraded or failing in the Monitoring section to see lost exports.",
  errors: "Report an error, then acknowledge it, from the Monitoring section.",
  traces: "Every fifth trace is an account sync whose Google call times out.",
  // Intelligence
  usage: "Typical household shows 90 days of spend. Heavy shows 500 requests across every app.",
  providers: "Mark a key as failing in the AI section, then test it here.",
  budgets: "Breach a budget in the AI section to see it blocked.",
  agents: "Pause every agent from the AI section.",
  "agent-runs": "Start a run in the AI section and step it to watch it stream.",
  mcp: "Typical household has a pending consent request and one revoked client.",
  // Connections
  accounts: "Typical household has one account to sign in again and one failing calls. Heavy lists 30.",
  bindings: "Grant or revoke app access in the Connections section.",
  executions: "Typical household has one write waiting for approval. Heavy lists 400 requests.",
  webhooks: "Typical household has a failing outgoing webhook. Deliver or fail one from the Connections section."
}

/**
 * The Go to entries of one page definition: the page itself, then each record page the world has a record for.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const pageEntries = (world: World, page: Page, label: string): ReadonlyArray<PreviewPage> => [
  { label, path: pathOf(page), hint: hints[page] },
  ...records[page]?.(world) ?? []
]

/**
 * Every page, by section, then the session checks.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const pages: PageList<World> = (world) => [
  ...groups.flatMap(([section, entries]) =>
    entries.length === 0 ? [] : [{
      title: section,
      pages: entries.flatMap(([page, label]) => pageEntries(world, page, label))
    }]
  ),
  {
    title: "Sessions",
    pages: [
      { label: "Overview as a guest", path: "/", session: "guest", hint: "A guest is refused the owner's pages." },
      { label: "Overview signed out", path: "/", session: "signedOut", hint: "Shows the sign-in screen." },
      { label: "Overview after the session expired", path: "/", session: "expired" }
    ]
  },
  {
    title: "Not found",
    pages: [
      // No world numbers its runs this high, so the server answers `Missing`.
      { label: "A deleted run", path: "/runs/" + previewId("run", 0xfffff), hint: "Shows the not-found state." },
      { label: "An unknown page", path: "/no-such-page" }
    ]
  }
]
