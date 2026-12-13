/**
 * List, telemetry samples and time-aligned spans.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ChevronRight } from "@envoyos/ui/icons"
import { Illustration, type IllustrationName } from "@envoyos/ui/illustration"
import { SearchField } from "@envoyos/ui/input"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { type ReactNode, useState } from "react"

import { usePreference } from "@envoyos/react/Access"
import { AppLabel } from "@envoyos/ui/app-label"
import { Option, Schema } from "effect"
import RunVolume from "../features/execution/components/RunVolume.tsx"
import { type Page, pages } from "../features/shell/model/pages.ts"
import { useScreen } from "../hooks/useScreen.ts"
import { activityFields, columns, type Conditions, empty, matchesRules, orderRows, ruleSet } from "../lib/collection.ts"
import { display, type Entry, keyOf, title, type View } from "../lib/records.ts"
import { AiFilter } from "./AiFilter.tsx"
import { FilterBar, FilterButton } from "./CollectionFilters.tsx"
import { defaults, DisplayOptions, displaySettings } from "./DisplayOptions.tsx"
import { RecordLayouts } from "./RecordLayouts.tsx"
import { AppLink } from "./RecordLinks.tsx"
import { Status } from "./Status.tsx"

const decodeFilters = Schema.decodeOption(Schema.fromJsonString(ruleSet))
const decodeSettings = Schema.decodeOption(Schema.fromJsonString(displaySettings))

const artwork: Record<Page, IllustrationName> = {
  overview: "Monitoring",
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
  settings: "Setup"
}

type Link = (page: Page, id?: string, before?: string) => string

function duration(row: Entry) {
  const value = row.updated ?? row.at ?? row.occurred ?? row.created ?? row.started ?? row.expires ?? row.nextAt ??
    row.lastUse ?? row.verified ?? row.checked
  if (typeof value !== "number") return ""
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  })
}

/**
 * Render a page with bounded local filtering and server cursors on supported resources.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Collection(
  { view, rows, href, name, children, range, clearRange }: {
    children?: (records: ReadonlyArray<Entry>) => ReactNode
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
  const matches = page === "activity" ?
    rows.map((row) => {
      const words = title(row).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[._-]+/g, " ")
      return { ...row, title: words.charAt(0).toUpperCase() + words.slice(1) }
    }) :
    rows.filter((row) => !overview || row.section === "Runs")
  const filters = columns(matches, page === "activity")
  const available = filters.filter((column) => column.field !== "text")
  const dates = new Set(available.filter((c) => c.date).map((c) => c.field))
  const savedSettings = Option.getOrElse(decodeSettings(displayState), () => defaults)
  const settings = page === "activity" && !savedSettings.activityFields
    ? {
      ...savedSettings,
      hidden: [...new Set([...savedSettings.hidden, ...activityFields.map(([field]) => field)])],
      activityFields: true
    }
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
  const filtered = range || term || conditions.rules.length > 0
  const more = ["inbox", "events", "activity", "devices", "guests", "credentials", "shares", "sessions"].includes(page)
  const maxDuration = page === "traces" ? Math.max(1, ...records.map((row) => Number(row.durationMs ?? 0))) : 1
  const Icon = pages.find(([key]) => key === page)![2]

  return (
    <>
      {rows.length > 0 && (page === "runs" || page === "queues") && (
        <RunVolume rows={rows} queue={page === "queues"} conditions={conditions} change={change} />
      )}
      {rows.length > 0 && (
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
                defaultTable={page === "inbox"}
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
            {!spans && active.layout !== "Default" ?
              (
                <RecordLayouts
                  rows={records.slice(0, limit)}
                  columns={available}
                  settings={active}
                  href={href}
                  view={view}
                />
              ) :
              children ?
              children(spans ? records : records.slice(0, limit)) :
              (
                <>
                  <div className="flex items-center justify-between h-[34px] px-3 @min-[720px]:px-[22px] bg-panel border-y border-hairline text-xs [&_small]:ml-1 [&_small]:text-fg-muted [&_span+span]:text-fg-muted">
                    <span>
                      {overview ? "Workflow" : name} <small>{records.length}</small>
                    </span>
                    <span>{page === "traces" ? "Duration" : "Details"}</span>
                  </div>
                  {records.slice(0, limit).map((row, index) => {
                    const key = keyOf(row)
                    const target = overview ? "runs" : page
                    const label = title(row)
                    const trace = page === "traces" && typeof row.trace === "string"
                    const detail = trace ? display("durationMs", row.durationMs) : row.value !== undefined
                      ? display(String(row.name), row.value)
                      : duration(row) ||
                        String(
                          row.section ?? row.kind ?? row.provider ?? row.host ?? row.scope ?? row.role ?? row.version ??
                            ""
                        )
                    return (
                      <div
                        className="relative flex items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 h-11 border-b border-hairline/65 tabular-nums hover:bg-hover aria-[current]:bg-selected [&>svg]:flex-none [&>svg]:text-icon-muted [&_small]:w-1/4 [&_small]:text-right [&_small]:truncate [&_small]:text-xs [&_small]:text-fg-muted @min-[720px]:[&_[data-tone]]:w-[105px] @max-[480px]:[&_[data-tone]+small]:hidden @max-[480px]:[&>svg:last-child]:hidden"
                        key={key + index}
                        aria-current={!spans && key === id ? "true" : undefined}
                      >
                        <Icon size={16} />
                        <a
                          data-record=""
                          href={page === "traces" && !trace ? undefined : href(target, trace ? String(row.trace) : key)}
                          className="truncate flex-1 font-medium after:absolute after:inset-0"
                        >
                          {label === row.app ? <AppLabel app={label} /> : label}
                        </a>
                        <span className="w-[16%] truncate text-xs text-fg-muted @max-[720px]:hidden">
                          {typeof row.app === "string" && row.app !== label
                            ? <AppLink app={row.app} />
                            : String(row.app !== label ? row.section ?? "" : row.provider ?? "")}
                        </span>
                        {trace && typeof row.durationMs === "number" && (
                          <span className="w-[18%] rounded-sm bg-field h-1.5 @max-[540px]:hidden">
                            <span
                              className="block rounded-sm h-full bg-accent"
                              style={{ width: row.durationMs / maxDuration * 100 + "%" }}
                            />
                          </span>
                        )}
                        <Status row={row} />
                        <small>{detail}</small>
                        <ChevronRight size={13} />
                      </div>
                    )
                  })}
                </>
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
