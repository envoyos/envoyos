/**
 * List, telemetry samples and time-aligned spans.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Illustration, type IllustrationName } from "@envoyos/ui/illustration"
import { SearchField } from "@envoyos/ui/input"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { type ReactNode, useState } from "react"

import { usePreference } from "@envoyos/react/Access"
import { Equal, Option, Schema } from "effect"
import RunVolume from "../features/execution/components/RunVolume.tsx"
import { usd } from "../features/intelligence/model/spend.ts"
import type { Page } from "../features/shell/model/pages.ts"
import { useScreen } from "../hooks/useScreen.ts"
import { activityFields, columns, type Conditions, empty, matchesRules, orderRows, ruleSet } from "../lib/collection.ts"
import { type Entry, keyOf, title, type View } from "../lib/records.ts"
import { AiFilter } from "./AiFilter.tsx"
import { FilterBar, FilterButton } from "./CollectionFilters.tsx"
import { DisplayOptions, displaySettings, tableDefaults } from "./DisplayOptions.tsx"
import { RecordLayouts } from "./RecordLayouts.tsx"

const decodeFilters = Schema.decodeOption(Schema.fromJsonString(ruleSet))
const decodeSettings = Schema.decodeOption(Schema.fromJsonString(displaySettings))

const artwork: Record<Page, IllustrationName> = {
  overview: "Monitoring",
  automations: "Workflows",
  inbox: "Inbox",
  activity: "Activity",
  applications: "Projects",
  deployments: "Deployments",
  machines: "Servers",
  infrastructure: "Compute",
  workflows: "Workflows",
  runs: "Processing",
  schedules: "Schedules",
  queues: "Queue",
  events: "Events",
  approvals: "Permissions",
  database: "Replicas",
  storage: "Storage",
  uploads: "Uploads",
  cache: "Cache",
  search: "Search",
  backups: "Backups",
  providers: "Compute",
  "ai-access": "Compute",
  models: "Compute",
  agents: "People",
  "agent-runs": "Processing",
  mcp: "Terminal",
  usage: "Analytics",
  budgets: "Billing",
  accounts: "Connections",
  bindings: "Permissions",
  integrations: "Connections",
  executions: "Activity",
  webhooks: "Routing",
  notifications: "Alerts",
  logs: "Logs",
  traces: "Traces",
  metrics: "Metrics",
  errors: "Failed",
  incidents: "Incidents",
  alerts: "Alerts",
  guests: "Invites",
  shares: "Sharing",
  sessions: "Sessions",
  devices: "Access",
  credentials: "Secrets",
  audit: "Audit",
  updates: "Deployments",
  services: "Compute",
  settings: "Setup"
}

const emptyGuidance: Partial<Record<Page, string>> = {
  applications:
    "Use envoyos app install with a signed release to add an application. Review its permissions before applying the plan.",
  deployments: "Check that the server has reported its release and readiness.",
  machines: "Start a worker and check that it can reach the server.",
  workflows: "Installed apps register workflows when they start.",
  runs: "Start a workflow to see its attempts and results here.",
  queues: "No jobs are running or waiting for a worker.",
  schedules: "Recurring and one-time jobs appear when an app registers a schedule.",
  approvals: "Requests that need your approval appear here.",
  storage: "Files appear here after an application finishes an upload.",
  uploads: "Transfers appear when an app starts an upload.",
  models: "Connect a provider, then create a profile for the model you want to use.",
  providers: "Add a provider to make its models available for profiles.",
  agents: "Agents appear when an app registers them.",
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
  { view, rows, href, name, children, range, clearRange }: {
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
  const overview = page === "overview"
  const [term, setTerm] = useState("")
  const [filter] = useDebouncedValue(term, { wait: 100 })
  const [limit, setLimit] = useState(50)
  const prefix = (useScreen().operator.preview ? "console.demo." : "console.") + page
  const [saved, setSaved] = usePreference(prefix + ".filters", "", "json")
  const [displayState, setDisplayState] = usePreference(prefix + ".display", "", "json")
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
    rows.map((row) => {
      const words = title(row).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[._-]+/g, " ")
      return { ...row, title: words.charAt(0).toUpperCase() + words.slice(1) }
    }) :
    rows
  const filters = columns(matches, page === "activity" || page === "events", page === "usage").filter((c) =>
    page !== "applications" || c.field !== "host"
  )
  const available = filters.filter((column) => column.field !== "text")
  const dates = new Set(available.filter((c) => c.date).map((c) => c.field))
  const extraHidden = page === "models" ?
    ["revision", ...(matches.some((row) => Array.isArray(row.apps) && row.apps.length) ? [] : ["apps"])] :
    page === "activity" ?
    ["revision", ...activityFields.map(([field]) => field)] :
    page === "events"
    ? ["causation", "correlation"]
    : []
  const defaults = extraHidden.length
    ? { ...tableDefaults, activityFields: true, hidden: [...tableDefaults.hidden, ...extraHidden] }
    : tableDefaults
  const stored = Option.getOrElse(decodeSettings(displayState), () => defaults)
  const savedSettings = stored.layout === "Default" ? { ...stored, layout: "Table" as const } : stored
  const settings = extraHidden.length && !savedSettings.activityFields
    ? { ...savedSettings, hidden: [...new Set([...savedSettings.hidden, ...extraHidden])], activityFields: true }
    : savedSettings
  const active = overview || settings.group &&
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
        row.name,
        row.app,
        row.id,
        row.trace,
        row.provider,
        row.section,
        row.kind,
        row.target,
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
  const compact = rows.length <= 6 && !filtered && !saved && !displayState && [
    "backups",
    "agents",
    "budgets",
    "usage",
    "models",
    "providers",
    "accounts",
    "bindings",
    "integrations",
    "webhooks",
    "guests",
    "shares",
    "sessions",
    "devices",
    "credentials",
    "notifications",
    "alerts"
  ].includes(page)
  const guidance = !filtered && !view.before ? emptyGuidance[page] : undefined
  const more = ["inbox", "events", "activity", "devices", "guests", "credentials", "shares", "sessions"].includes(page)

  return (
    <>
      {rows.length > 0 && (page === "runs" || page === "queues") && (
        <RunVolume rows={rows} queue={page === "queues"} conditions={conditions} change={change} />
      )}
      {compact && <div className="h-4" />}
      {(overview || rows.length > 0 && !compact) && (
        <div className="flex flex-wrap min-h-11 py-2 items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 text-xs text-fg-muted">
          {overview ?
            <h2 className="flex-1 text-sm font-[550] text-fg">Recent runs</h2> :
            (
              <SearchField
                className="mr-auto min-w-32 flex-1 max-w-72"
                value={term}
                placeholder={"Search " + name.toLowerCase()}
                aria-label={"Search " + name}
                onValueChange={setTerm}
              />
            )}
          {overview && <a href={href("runs")}>View all</a>}
          {!overview && (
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
          )}
        </div>
      )}
      {ai && <AiFilter columns={filters} close={() => setAi(false)} change={change} />}
      <FilterBar {...props} />
      {records.length === 0 ?
        (
          <section className="grid min-h-[45vh] justify-items-center content-center gap-3 p-5 text-center text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
            <Illustration name={filtered ? "Search" : artwork[page]} />
            <h2>
              {filtered
                ? "No matches"
                : view.before
                ? "No older records"
                : overview
                ? "No recent runs"
                : page === "queues"
                ? "Queue clear"
                : page === "inbox"
                ? "Inbox zero"
                : "No " + name.toLowerCase() + " yet"}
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
              : more && rows.length === 50 && (
                <a
                  className="block text-xs py-3 px-[22px] wrap-anywhere text-fg-muted"
                  href={href(page, "", keyOf(rows[rows.length - 1]!))}
                >
                  Next page →
                </a>
              )}
          </>
        )}
    </>
  )
}
