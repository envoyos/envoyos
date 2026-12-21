/**
 * List, telemetry samples and time-aligned spans.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import type { IllustrationProps } from "@envoyos/ui/illustration"
import {
  IllustrationAudit,
  IllustrationInvites,
  IllustrationPeople,
  IllustrationPermissions,
  IllustrationSecrets,
  IllustrationSessions
} from "@envoyos/ui/illustrations/identity"
import {
  IllustrationCache,
  IllustrationCompute,
  IllustrationQueue,
  IllustrationReplicas,
  IllustrationRouting,
  IllustrationServers
} from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationSharing, IllustrationUploads } from "@envoyos/ui/illustrations/library"
import {
  IllustrationBilling,
  IllustrationFailed,
  IllustrationProcessing,
  IllustrationSetup
} from "@envoyos/ui/illustrations/lifecycle"
import {
  IllustrationAlerts,
  IllustrationEvents,
  IllustrationMetrics,
  IllustrationMonitoring,
  IllustrationSchedules,
  IllustrationTraces
} from "@envoyos/ui/illustrations/operations"
import {
  IllustrationAccess,
  IllustrationActivity,
  IllustrationAnalytics,
  IllustrationBackups,
  IllustrationConnections,
  IllustrationDeployments,
  IllustrationInbox,
  IllustrationLogs,
  IllustrationProjects,
  IllustrationSearch,
  IllustrationStorage,
  IllustrationTerminal,
  IllustrationWorkflows
} from "@envoyos/ui/illustrations/workspace"
import { SearchField } from "@envoyos/ui/input"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { type ComponentType, type ReactNode, useState } from "react"

import { usePreference } from "@envoyos/react/Access"
import { Equal, Option, Schema } from "effect"
import { usd } from "../features/intelligence/model/spend.ts"
import type { Page } from "../features/shell/model/pages.ts"
import { useCollectionDisplay } from "../hooks/useCollectionDisplay.ts"
import {
  activityFields,
  columns,
  type Conditions,
  empty,
  matchesRules,
  orderRows,
  raw,
  ruleSet
} from "../lib/collection.ts"
import { type Entry, humanize, keyOf, pageSizes, recordName, title, type View } from "../lib/records.ts"
import { AiFilter } from "./AiFilter.tsx"
import { FilterBar, FilterButton } from "./CollectionFilters.tsx"
import { DisplayOptions, tableDefaults } from "./DisplayOptions.tsx"
import { RecordLayouts } from "./RecordLayouts.tsx"

const decodeFilters = Schema.decodeOption(Schema.fromJsonString(ruleSet))

const artwork: Record<Page, ComponentType<IllustrationProps>> = {
  overview: IllustrationMonitoring,
  automations: IllustrationWorkflows,
  inbox: IllustrationInbox,
  activity: IllustrationActivity,
  applications: IllustrationProjects,
  deployments: IllustrationDeployments,
  machines: IllustrationServers,
  infrastructure: IllustrationCompute,
  workflows: IllustrationWorkflows,
  runs: IllustrationProcessing,
  schedules: IllustrationSchedules,
  queues: IllustrationQueue,
  events: IllustrationEvents,
  approvals: IllustrationPermissions,
  database: IllustrationReplicas,
  storage: IllustrationStorage,
  uploads: IllustrationUploads,
  cache: IllustrationCache,
  search: IllustrationSearch,
  backups: IllustrationBackups,
  retention: IllustrationAudit,
  providers: IllustrationCompute,
  "ai-access": IllustrationCompute,
  models: IllustrationCompute,
  agents: IllustrationPeople,
  "agent-runs": IllustrationProcessing,
  mcp: IllustrationTerminal,
  usage: IllustrationAnalytics,
  budgets: IllustrationBilling,
  accounts: IllustrationConnections,
  bindings: IllustrationPermissions,
  integrations: IllustrationConnections,
  executions: IllustrationActivity,
  webhooks: IllustrationRouting,
  notifications: IllustrationAlerts,
  logs: IllustrationLogs,
  traces: IllustrationTraces,
  metrics: IllustrationMetrics,
  errors: IllustrationFailed,
  guests: IllustrationInvites,
  shares: IllustrationSharing,
  sessions: IllustrationSessions,
  devices: IllustrationAccess,
  credentials: IllustrationSecrets,
  audit: IllustrationAudit,
  updates: IllustrationDeployments,
  services: IllustrationCompute,
  settings: IllustrationSetup
}

const emptyTitles: Partial<Record<Page, string>> = {
  approvals: "Nothing needs approval",
  audit: "No audit entries yet",
  bindings: "No apps have access",
  errors: "No errors in this time range",
  events: "No events recorded",
  logs: "No logs in this time range",
  mcp: "No MCP clients yet",
  queues: "The queue is empty",
  shares: "Nothing shared yet",
  traces: "No traces in this time range"
}

const emptyGuidance: Partial<Record<Page, string>> = {
  applications: "Choose an app from the catalog or import a signed release. Review its permissions before installing.",
  deployments: "Check that the server has reported its release and readiness.",
  machines: "Start a worker and check that it can reach the server.",
  workflows: "Installed apps register workflows when they start.",
  runs: "Start a workflow to see its attempts and results here.",
  queues: "No jobs are running or waiting for a worker.",
  schedules: "Recurring and one-time jobs appear when an app registers a schedule.",
  approvals: "When an app needs your permission, you can review the request here.",
  audit: "Changes to workspace access and settings appear here.",
  events: "Apps publish events when something changes.",
  logs: "Try a longer time range or choose another app.",
  traces: "Try a longer time range or choose another app.",
  mcp: "Add a client to let an AI tool use selected app actions.",
  webhooks: "Add a webhook to receive events from a connected service.",
  credentials: "Saved API keys and other credentials appear here.",
  storage: "Files appear here after an application finishes an upload.",
  uploads: "Transfers appear when an app starts an upload.",
  models: "Connect a provider, then create a profile for the model you want to use.",
  providers: "Add a provider to make its models available for profiles.",
  agents: "Create an agent or start with an app template.",
  usage: "Token counts and costs appear after the first model request.",
  budgets: "Add a spending limit for an app or share one across applications.",
  accounts: "Connect an account before granting an application access to it.",
  bindings: "A grant limits an application to specific operations on one account.",
  executions: "Calls to connected services appear here with their outcomes.",
  devices: "Paired clients appear here. You can revoke their access at any time.",
  guests: "Invite a guest from an application to grant access.",
  shares: "Create a share in an app to manage its expiry and access here."
}

type Link = (page: Page, id?: string, before?: string) => string

/**
 * Render a page with bounded local filtering and server cursors on supported resources.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Collection(
  { view, rows, href, name, children, range, clearRange, toolbar, search, next, summary }: {
    toolbar?: ReactNode
    /** A chart above the list that filters it, such as runs by status. */
    summary?: (filters: { conditions: Conditions; change: (next: Conditions) => void }) => ReactNode
    /** The server's cursor for the following page. Without it, a full page stands for a following one. */
    next?: string | null | undefined
    search?: { value: string; change: (term: string) => void }
    children?: ((records: ReadonlyArray<Entry>) => ReactNode) | undefined
    range?: readonly [number, number] | undefined
    clearRange?: () => void
    view: View
    rows: ReadonlyArray<Entry>
    href: Link
    name: string
  }
) {
  const { page, id } = view
  const [localTerm, setLocalTerm] = useState("")
  const term = search?.value ?? localTerm
  const setTerm = search?.change ?? setLocalTerm
  const [filter] = useDebouncedValue(term, { wait: 100 })
  const [limit, setLimit] = useState(50)
  const { prefix, savedDisplay, setDisplayState } = useCollectionDisplay()
  const [saved, setSaved] = usePreference(prefix + ".filters", "", "json")
  const [conditions, change] = useState<Conditions>(empty)
  const matches = page === "budgets" || page === "usage" ?
    rows.map((row) => {
      const item = { ...row }
      for (const key of ["limit", "cost", "outstanding"]) {
        if (typeof item[key] === "number") item[key] = usd(item[key])
      }
      return item
    }) :
    page === "activity" || page === "events" ?
    rows.map((row) => ({ ...row, title: humanize(title(row)) })) :
    rows
  const filters = columns(matches, page === "activity" || page === "events", page === "usage").filter((c) =>
    page !== "applications" || c.field !== "host"
  )
  const available = filters.filter((column) => column.field !== "text")
  const dates = new Set(available.filter((c) => c.date).map((c) => c.field))
  const extraHidden = page === "usage" && matches.some((row) => typeof row.started === "number") ?
    ["app", "provider", "role", "finished", "durationMs", "outstanding", "input", "output", "cached", "agent"] :
    page === "queues" ?
    ["version", "updated"] :
    page === "models" ?
    ["revision", "rates", "context", "maxTokens", "apps", "roles", "modes"] :
    page === "activity" ?
    ["revision", ...activityFields.map(([field]) => field)] :
    page === "events"
    ? ["causation", "correlation"]
    : []
  const base = extraHidden.length
    ? { ...tableDefaults, hidden: [...tableDefaults.hidden, ...extraHidden] }
    : tableDefaults
  const defaults = page === "activity" && available.some((column) => column.field === "occurred" && column.date)
    ? { ...base, layout: "Timeline" as const, group: "occurred" }
    : base
  const settings = savedDisplay ?? defaults
  const active = settings.group &&
      !available.some((c) => c.field === settings.group && (settings.layout === "Timeline" ? c.date : c.groupable))
    ? defaults
    : settings
  const [ai, setAi] = useState(false)
  const props = {
    openAi: () => setAi(true),
    columns: filters,
    conditions,
    change,
    saved: Option.getOrElse(decodeFilters(saved), () => empty),
    save: (value: Conditions) => setSaved(value.rules.length ? JSON.stringify(value) : "")
  }
  const now = new Date()
  const records = orderRows(
    matches.filter((row) =>
      (!range || Number(row.at) >= range[0] && Number(row.at) < range[1]) &&
      matchesRules(row, conditions, dates, now) &&
      [
        title(row),
        recordName(page, row),
        row.name,
        row.app,
        row.id,
        row.trace,
        row.provider,
        ...(page === "models" ? [row.model, raw(row, "apps"), raw(row, "roles")] : []),
        row.section,
        row.kind,
        ...(page === "credentials" ? [row.purpose, row.dependents] : []),
        ...(page === "guests" ? [row.role, row.guestId, row.workspace] : []),
        row.target,
        row.resourceId,
        row.operation,
        row.action,
        row.job,
        row.summary,
        row.category
      ].join(" ").toLowerCase().includes(filter.toLowerCase())
    ),
    active.order || (active.layout === "Timeline" ? active.group : ""),
    active.order ? active.descending : active.layout === "Timeline"
  )
  const spans = page === "traces" && id
  const customTable = active.layout === "Table" && !active.group && Equal.equals(active.hidden, defaults.hidden)
  const filtered = range || term || conditions.rules.length > 0
  const guidance = !filtered && !view.before ? emptyGuidance[page] : undefined
  const following = next === undefined ? rows.length === pageSizes[page] && keyOf(rows[rows.length - 1]!) : next
  const Artwork = artwork[page]

  return (
    <>
      {rows.length > 0 && summary?.({ conditions, change })}
      {(toolbar || rows.length > 0 || filtered || saved || savedDisplay) && (
        <div className="flex flex-wrap min-h-11 py-2 items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 text-xs text-fg-muted">
          <SearchField
            className="mr-auto min-w-32 flex-1 max-w-72"
            value={term}
            placeholder={page === "mcp" ? "Search MCP" : "Search " + name.toLowerCase()}
            aria-label={"Search " + name}
            onValueChange={setTerm}
          />
          {toolbar}
          <div className="flex items-center gap-1.5">
            <FilterButton {...props} />
            {!spans && (
              <DisplayOptions
                defaults={defaults}
                settings={active}
                columns={available}
                change={(value) => setDisplayState(JSON.stringify(value))}
              />
            )}
          </div>
        </div>
      )}
      {ai && <AiFilter columns={filters} close={() => setAi(false)} change={change} />}
      <FilterBar {...props} />
      {records.length === 0 ?
        (
          <section className="grid min-h-[min(45dvh,24rem)] justify-items-center content-center gap-3 p-5 text-center text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
            {filtered ? <IllustrationSearch /> : <Artwork />}
            <h2>
              {filtered
                ? "No matches"
                : view.before
                ? "No older records"
                : page === "inbox"
                ? view.inbox === "unread" ? "No unread messages" : "Your inbox is empty"
                : emptyTitles[page] ?? "No " + name.toLowerCase() + " yet"}
            </h2>
            {guidance && <p className="max-w-sm text-xs leading-relaxed">{guidance}</p>}
            {!filtered && view.before && (
              <a href={href(page, "", "")} className="text-xs text-accent hover:underline">Return to latest</a>
            )}
            {filtered && (
              <Button
                variant="secondary"
                onClick={() => {
                  clearRange?.()
                  setTerm("")
                  change(empty)
                }}
              >
                Clear filters
              </Button>
            )}
          </section>
        ) :
        (
          <>
            {children && (spans || customTable) ?
              children(spans ? records : records.slice(0, limit)) :
              (
                <RecordLayouts
                  rows={records.slice(0, limit)}
                  columns={available}
                  settings={active}
                  href={href}
                  view={view}
                />
              )}
            {!spans && records.length > limit
              ? <Button variant="ghost" onClick={() => setLimit(limit + 50)}>Show more</Button>
              : following && (
                <a
                  className="block text-xs py-3 px-[22px] wrap-anywhere text-fg-muted"
                  href={href(page, "", following)}
                >
                  Next page →
                </a>
              )}
          </>
        )}
    </>
  )
}
