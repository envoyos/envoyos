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
    rows.filter((row) => !overview || row.section === "Runs")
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
  const more = ["inbox", "events", "activity", "devices", "guests", "credentials", "shares", "sessions"].includes(page)

  return (
    <>
      {rows.length > 0 && (page === "runs" || page === "queues") && (
        <RunVolume rows={rows} queue={page === "queues"} conditions={conditions} change={change} />
      )}
      {compact && <div className="h-4" />}
      {rows.length > 0 && !compact && (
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
          <section className="grid min-h-[45vh] justify-items-center content-center gap-3 text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
            <Illustration name={filtered ? "Search" : artwork[page]} />
            <h2>
              {filtered
                ? "No matches"
                : overview
                ? "No recent runs"
                : page === "inbox"
                ? "Inbox zero"
                : "No " + name.toLowerCase() + " yet"}
            </h2>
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
