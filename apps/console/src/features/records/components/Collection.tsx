/**
 * List, telemetry samples and time-aligned spans.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, ChevronRight, FilterIcon, Search } from "@envoyos/ui/icons"
import { Illustration } from "@envoyos/ui/illustration"
import { useDebouncedValue } from "@tanstack/react-pacer"
import { lazy, Suspense, useState } from "react"

import { type Page, pages } from "../../shell/model/pages.ts"
import { display, type Entry, keyOf, state, title, type View } from "../model/records.ts"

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

/**
 * Preserve the textual state when color is unavailable.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Status({ row }: { row: Entry }) {
  const name = state(row)
  if (!name) return null
  const tone = /error|failed|critical|expired|revoked|offline|high|unavailable/i.test(name)
    ? "red"
    : /stale|pending|waiting|paused|warning|queued|drain/i.test(name)
    ? "yellow"
    : /completed|connected|active|verified|resolved|current|approved|delivered/i.test(name)
    ? "green"
    : "grey"
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs capitalize text-fg-muted [&_i]:size-[9px] [&_i]:rounded-full [&_i]:border [&_i]:border-icon-muted data-[tone=red]:[&_i]:bg-danger data-[tone=yellow]:[&_i]:bg-warning data-[tone=green]:[&_i]:bg-[#48a782]"
      data-tone={tone}
    >
      <i />
      {name.replaceAll("_", " ")}
    </span>
  )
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
  { view, rows, href, name }: { view: View; rows: ReadonlyArray<Entry>; href: Link; name: string }
) {
  const { page, id } = view
  const overview = page === "overview"
  const [term, setTerm] = useState("")
  const [filter] = useDebouncedValue(term, { wait: 100 })
  const [status, setStatus] = useState("")
  const [limit, setLimit] = useState(50)
  const [mode, setMode] = usePreference("console.trace", "Application")
  const [order, setOrder] = useState("Default")
  const matches = rows.filter((row) => !overview || row.section === "Runs")
  const statuses = [...new Set(matches.map(state).filter(Boolean))]
  const records = matches.filter((row) =>
    (!status || state(row) === status) &&
    [title(row), row.app, row.id, row.trace, row.provider, row.section, row.kind, row.target].join(" ").toLowerCase()
      .includes(filter.toLowerCase())
  )
  if (order === "Name") records.sort((a, b) => title(a).localeCompare(title(b)))
  if (order === "Status") records.sort((a, b) => state(a).localeCompare(state(b)))
  const spans = page === "traces" && id
  const start = Math.min(...records.map((row) => Number(row.at)))
  const width = Math.max(1, ...records.map((row) => Number(row.at) - start + Number(row.durationMs)))
  const more = ["inbox", "events", "activity", "devices", "guests", "credentials", "shares", "sessions"].includes(page)
  const Icon = pages.find(([key]) => key === page)![2]

  if ((page === "integrations" || page === "audit" || page === "logs") && rows.length) {
    return (
      <Suspense fallback="Loading table…">
        <Operations rows={rows} name={name} link={(key) => href(page, key)} />
      </Suspense>
    )
  }

  return (
    <>
      {page === "runs" && rows.length > 0 && (
        <Suspense fallback={<div className="h-[158px]" />}>
          <RunVolume rows={rows} />
        </Suspense>
      )}
      {overview && <Samples rows={rows.filter((row) => row.freshness)} href={href} />}
      <div className="flex h-11 items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 text-xs text-fg-muted [&_label]:flex [&_label]:items-center [&_label]:gap-1 [&_label]:min-w-0 [&_h2]:text-sm [&_h2]:text-fg [&_h2]:font-[550] [&>:first-child]:flex-1 [&_input]:min-w-0 [&_input]:w-[min(230px,100%)] [&_input]:text-fg [&_input]:text-[13px] [&_input]:p-1 [&_input]:rounded-sm [&_select]:max-w-[114px] @max-[480px]:[&_select]:max-w-[85px] @max-[480px]:[&_input]:text-base">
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
        {spans && (
          <select aria-label="Trace detail" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option>Application</option>
            <option>Detailed</option>
          </select>
        )}
        {statuses.length > 0 && (
          <label>
            <FilterIcon size={14} />
            <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Filter</option>
              {statuses.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        )}
        {overview
          ? <a href={href("runs")}>View all</a>
          : (
            <select aria-label="Sort by" value={order} onChange={(e) => setOrder(e.target.value)}>
              <option>Default</option>
              <option>Name</option>
              <option>Status</option>
            </select>
          )}
      </div>
      {records.length === 0 ?
        (
          <section className="grid min-h-[45vh] justify-items-center content-center gap-3 text-fg-muted [&_h2]:font-medium [&_h2]:text-fg">
            <Illustration
              name={term
                ? "Search"
                : page === "inbox"
                ? "Inbox"
                : page === "storage"
                ? "Storage"
                : page === "backups"
                ? "Backups"
                : "Activity"}
            />
            <h2>{term || status ? "No matches" : overview ? "No recent runs" : "No " + name.toLowerCase() + " yet"}</h2>
            {(term || status) && (
              <Button
                variant="secondary"
                onClick={() => {
                  setTerm("")
                  setStatus("")
                }}
              >
                Clear filters
              </Button>
            )}
          </section>
        ) :
        (
          <>
            <div className="flex items-center justify-between h-[34px] px-3 @min-[720px]:px-[22px] bg-panel border-y border-hairline text-xs [&_small]:ml-1 [&_small]:text-fg-muted [&_span+span]:text-fg-muted">
              <span>
                {overview ? "Workflow" : name} <small>{records.length}</small>
              </span>
              <span>{spans ? "Duration" : "Details"}</span>
            </div>
            {records.slice(0, limit).map((row, index) => {
              const key = keyOf(row)
              const target = overview || page === "queues" ? "runs" : page
              const label = title(row)
              const trace = page === "traces" && typeof row.trace === "string"
              const detail = row.value !== undefined
                ? display(String(row.name), row.value)
                : duration(row) ||
                  String(
                    row.section ?? row.kind ?? row.provider ?? row.host ?? row.scope ?? row.role ?? row.version ?? ""
                  )
              return (
                <a
                  data-record=""
                  className="flex items-center px-3 gap-2 @min-[720px]:px-[22px] @min-[720px]:gap-3 h-11 border-b border-hairline/65 tabular-nums hover:bg-hover aria-[current]:bg-selected [&>svg]:flex-none [&>svg]:text-icon-muted [&_small]:w-1/4 [&_small]:text-right [&_small]:truncate [&_small]:text-xs [&_small]:text-fg-muted @min-[720px]:[&_[data-tone]]:w-[105px] @max-[480px]:[&_[data-tone]+small]:hidden @max-[480px]:[&>svg:last-child]:hidden"
                  key={key + index}
                  aria-current={!spans && key === id ? "true" : undefined}
                  href={href(target, trace ? String(row.trace) : key)}
                >
                  <Icon size={16} />
                  <span className="truncate flex-1 font-medium">{label}</span>
                  {spans ?
                    (
                      <>
                        <span className="relative h-2 w-[45%] rounded-sm bg-field [&_i]:absolute [&_i]:h-full [&_i]:min-w-0.5 [&_i]:bg-accent-solid [&_i]:rounded-sm">
                          <i
                            style={{
                              left: (Number(row.at) - start) / width * 100 + "%",
                              width: Number(row.durationMs) / width * 100 + "%"
                            }}
                          />
                        </span>
                        <small>{display("durationMs", row.durationMs)}</small>
                      </>
                    ) :
                    (
                      <>
                        <span className="w-[16%] truncate text-xs text-fg-muted @max-[720px]:hidden">
                          {String(row.app !== label ? row.app ?? row.section ?? "" : row.provider ?? "")}
                        </span>
                        <Status row={row} />
                        <small>{detail}</small>
                        <ChevronRight size={13} />
                      </>
                    )}
                </a>
              )
            })}
            {spans && mode === "Detailed" &&
              records.map((row, i) => (
                <div className="block text-xs py-3 px-[22px] wrap-anywhere text-fg-muted" key={i}>
                  {title(row)} · {String(row.span)} ·{" "}
                  {row.database ? display("database", row.database) : "No database activity recorded"}
                </div>
              ))}
            {records.length > limit
              ? <Button variant="ghost" onClick={() => setLimit(limit + 50)}>Show more</Button>
              : more && rows.length >= 50 && (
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
