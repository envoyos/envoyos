/**
 * List, telemetry samples and time-aligned spans.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, ChevronRight, Search } from "@envoyos/ui/icons"
import { Illustration, type IllustrationName } from "@envoyos/ui/illustration"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { lazy, Suspense, useState } from "react"

import { type Page, pages } from "../../shell/model/pages.ts"
import { display, type Entry, keyOf, state, title, type View } from "../model/records.ts"
import { ApplicationGrid } from "./Applications.tsx"
import { MetricTrend } from "./MetricTrend.tsx"
import { Queues } from "./Queues.tsx"
import { hasResourceView, ResourceViews } from "./ResourceViews.tsx"
import { SignalChart } from "./SignalChart.tsx"
import { Status } from "./Status.tsx"
import { Filters, ViewMenu } from "./ViewMenu.tsx"
import { Waterfall } from "./Waterfall.tsx"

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

const Operations = lazy(() => import("./Operations.tsx"))
const RunVolume = lazy(() => import("./RunVolume.tsx"))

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

function Samples({ rows, href }: { rows: ReadonlyArray<Entry>; href: Link }) {
  return (
    <section
      className="grid grid-cols-2 gap-2 p-3.5 @min-[720px]:grid-cols-3 @min-[720px]:gap-2.5 @min-[720px]:p-6 [&_time]:@max-[720px]:hidden"
      aria-label="System health"
    >
      {rows.map((row) => {
        const target = pages.find(([key]) => key === row.id)?.[0] ?? "metrics"
        const values = Object.entries(row.values ?? {}).slice(0, 3)

        return (
          <a
            className="min-w-0 flex flex-col p-3 @min-[720px]:p-4 rounded-lg border border-hairline bg-linear-to-br from-panel to-bg text-xs text-fg-muted hover:border-icon-muted wrap-anywhere"
            key={keyOf(row)}
            href={href(target)}
          >
            <header className="flex items-center justify-between gap-1 text-fg font-medium text-[13px] capitalize mb-3">
              {title(row)}
              <ArrowUpRight size={14} />
            </header>
            {values.length && row.freshness !== "unavailable"
              ? values.map(([key, value]) => (
                <div key={key}>
                  <strong className="text-lg @min-[720px]:text-[21px] tracking-tight font-[520] tabular-nums text-ink mr-1">
                    {display(key, value)}
                  </strong>{" "}
                  {key.replaceAll("_", " ")}
                </div>
              ))
              : (
                <strong className="text-lg @min-[720px]:text-[21px] tracking-tight font-[520] tabular-nums text-ink mr-1">
                  —
                </strong>
              )}
            <MetricTrend row={row} />
            <footer className="flex flex-wrap items-center justify-between gap-1 mt-auto pt-3 text-[11px]">
              <Status row={row} />
              {typeof row.collectedAt === "number" && <time>{new Date(row.collectedAt).toLocaleTimeString()}</time>}
            </footer>
          </a>
        )
      })}
    </section>
  )
}

/**
 * Render a page with bounded local filtering and server cursors on supported resources.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Collection(
  { view, rows, href, name }: {
    view: View
    rows: ReadonlyArray<Entry>
    href: Link
    name: string
  }
) {
  const { page, id } = view
  const overview = page === "overview"
  const [range, setRange] = useState<readonly [number, number]>()
  const [term, setTerm] = useState("")
  const [filter] = useDebouncedValue(term, { wait: 100 })
  const [status, setStatus] = useState("")
  const [limit, setLimit] = useState(50)
  const [app, setApp] = useState("")
  const [provider, setProvider] = useState("")
  const [order, setOrder] = useState("Default")
  const matches = rows.filter((row) => !overview || row.section === "Runs")
  const statuses = [...new Set(matches.map(state).filter(Boolean))]
  const matching = matches.filter((row) =>
    (!status || state(row) === status) && (!app || row.app === app) && (!provider || row.provider === provider) &&
    [title(row), row.app, row.id, row.trace, row.provider, row.section, row.kind, row.target].join(" ").toLowerCase()
      .includes(filter.toLowerCase())
  )
  const records = range ? matching.filter((row) => Number(row.at) >= range[0] && Number(row.at) < range[1]) : matching
  if (order === "Duration") records.sort((a, b) => Number(b.durationMs ?? 0) - Number(a.durationMs ?? 0))
  if (order === "Name") records.sort((a, b) => title(a).localeCompare(title(b)))
  if (order === "Status") records.sort((a, b) => state(a).localeCompare(state(b)))
  const spans = page === "traces" && id
  const groups = [
    { label: "Status", value: status, change: setStatus, options: statuses },
    {
      label: "Application",
      value: app,
      change: setApp,
      options: [...new Set(matches.flatMap((row) => typeof row.app === "string" ? [row.app] : []))]
    },
    {
      label: "Provider",
      value: provider,
      change: setProvider,
      options: [...new Set(matches.flatMap((row) => typeof row.provider === "string" ? [row.provider] : []))]
    }
  ]
  const filtered = range || term || status || app || provider
  const more = ["inbox", "events", "activity", "devices", "guests", "credentials", "shares", "sessions"].includes(page)
  const maxDuration = page === "traces" ? Math.max(1, ...records.map((row) => Number(row.durationMs ?? 0))) : 1
  const Icon = pages.find(([key]) => key === page)![2]

  if ((page === "integrations" || page === "audit" || page === "logs") && rows.length) {
    return (
      <Suspense fallback="Loading table…">
        {page === "logs" && <SignalChart rows={rows} traces={false} range={range} select={setRange} />}
        <Operations
          rows={range ? rows.filter((row) => Number(row.at) >= range[0] && Number(row.at) < range[1]) : rows}
          name={name}
          link={(key) => href(page, key)}
        />
      </Suspense>
    )
  }

  return (
    <>
      {page === "traces" && !id && <SignalChart rows={rows} traces range={range} select={setRange} />}
      {(page === "runs" || page === "queues") && rows.length > 0 && (
        <Suspense fallback={<div className="h-[158px]" />}>
          <RunVolume rows={rows} />
        </Suspense>
      )}
      {overview && rows.length > 0 && (
        <Samples key={view.since} rows={rows.filter((row) => row.freshness)} href={href} />
      )}
      {rows.length > 0 && (
        <div className="flex flex-wrap min-h-11 py-1.5 items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 text-xs text-fg-muted [&_label]:flex [&_label]:items-center [&_label]:gap-1 [&_label]:min-w-0 [&_h2]:text-sm [&_h2]:text-fg [&_h2]:font-[550] [&>:first-child]:flex-1 [&>:first-child]:min-w-20 [&_input]:min-w-0 [&_input]:w-[min(230px,100%)] [&_input]:text-fg [&_input]:text-[13px] [&_input]:p-1 [&_input]:rounded-sm @max-[480px]:[&_input]:text-base">
          {overview ? <h2>Recent runs</h2> : (
            <label>
              <Search size={14} />
              <input
                type="search"
                value={term}
                placeholder={"Search " + name.toLowerCase()}
                aria-label={"Search " + name}
                onChange={(e) => setTerm(e.target.value)}
              />
            </label>
          )}
          <Filters groups={groups} />
          {overview
            ? <a href={href("runs")}>View all</a>
            : !spans && (
              <ViewMenu
                label="Sort by"
                value={order}
                options={page === "traces" ? ["Default", "Duration", "Name", "Status"] : ["Default", "Name", "Status"]}
                change={setOrder}
              />
            )}
        </div>
      )}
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
                  setRange(undefined)
                  setTerm("")
                  setStatus("")
                  setApp("")
                  setProvider("")
                }}
              >
                Clear filters
              </Button>
            )}
          </section>
        ) :
        (
          <>
            {spans ?
              <Waterfall rows={rows} visible={records} /> :
              page === "queues" ?
              <Queues rows={records.slice(0, limit)} link={(id) => href("runs", id)} /> :
              page === "applications" ?
              <ApplicationGrid rows={records.slice(0, limit)} href={href} /> :
              hasResourceView(page) ?
              <ResourceViews page={page} key={view.since} rows={records.slice(0, limit)} href={href} /> :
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
                      <a
                        data-record=""
                        className="flex items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 h-11 border-b border-hairline/65 tabular-nums hover:bg-hover aria-[current]:bg-selected [&>svg]:flex-none [&>svg]:text-icon-muted [&_small]:w-1/4 [&_small]:text-right [&_small]:truncate [&_small]:text-xs [&_small]:text-fg-muted @min-[720px]:[&_[data-tone]]:w-[105px] @max-[480px]:[&_[data-tone]+small]:hidden @max-[480px]:[&>svg:last-child]:hidden"
                        key={key + index}
                        aria-current={!spans && key === id ? "true" : undefined}
                        href={page === "traces" && !trace ? undefined : href(target, trace ? String(row.trace) : key)}
                      >
                        <Icon size={16} />
                        <span className="truncate flex-1 font-medium">{label}</span>
                        <span className="w-[16%] truncate text-xs text-fg-muted @max-[720px]:hidden">
                          {String(row.app !== label ? row.app ?? row.section ?? "" : row.provider ?? "")}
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
                      </a>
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
