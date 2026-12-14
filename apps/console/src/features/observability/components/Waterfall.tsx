/**
 * Time-aligned operations in a single distributed trace.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react-host/Preferences"
import { useQuery } from "@envoyos/react/Requests"
import { Identifier } from "@envoyos/ui/identifier"
import { SearchField } from "@envoyos/ui/input"
import { useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useSpanSelection } from "../hooks/useSpanSelection.ts"

import { display, type Entry, fields, state, title } from "../../../lib/records.ts"

function elapsed(row: Entry) {
  return typeof row.durationMs === "number" ? Math.max(0, row.durationMs) : 0
}

/**
 * Keep the scale independent of search and show missing timings as unknown.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Waterfall({ rows, visible }: { rows: ReadonlyArray<Entry>; visible: ReadonlyArray<Entry> }) {
  const { selected, select } = useSpanSelection()
  const [sortValue, setSort] = usePreference("traces.sort", "off")
  const sort = sortValue === "on"
  const [databaseValue, setDatabase] = usePreference("traces.database", "off")
  const database = databaseValue === "on"
  const databaseSpans = visible.filter((row) => row.database || title(row).startsWith("PostgreSQL "))
  const subset = database && databaseSpans.length ? databaseSpans : visible

  const [zoomValue, setZoom] = usePreference("traces.zoom", "off")
  const zoom = zoomValue === "on"
  const [panel, setPanel] = useState("Fields")
  const [expanded, setExpanded] = useState(true)
  const [wide, setWide] = useState(false)
  const [query, setQuery] = useState("")
  const [folds, setFolds] = useState<ReadonlySet<unknown>>(new Set())
  const children = new Map<unknown, Array<Entry>>()
  const ordered = subset.toSorted((a, b) => Number(a.at) - Number(b.at))
  const ids = new Set(ordered.map((row) => row.span).filter(Boolean))
  for (const row of ordered) {
    if (!row.parent || !ids.has(row.parent)) continue
    const group = children.get(row.parent) ?? []
    group.push(row)
    children.set(row.parent, group)
  }
  const spans: Array<Entry> = []
  const visited = new Set<Entry>()
  function visit(row: Entry, hidden = false) {
    if (visited.has(row)) return
    visited.add(row)
    if (!hidden) spans.push(row)
    for (const child of children.get(row.span) ?? []) visit(child, hidden || folds.has(row.span))
  }
  if (sort) spans.push(...ordered.toSorted((a, b) => elapsed(b) - elapsed(a)))
  else {
    for (const row of ordered) if (!row.parent || !ids.has(row.parent)) visit(row)
    for (const row of ordered) visit(row)
  }
  const current = spans.find((row) => String(row.span ?? row.id) === selected) ??
    spans.find((row) => /error|fail|^2$/i.test(state(row))) ?? spans[0]!
  const parents = new Map(rows.filter((row) => row.span).map((row) => [row.span, row]))
  const start = Math.min(...rows.map((row) => Number(row.at)))
  const total = Math.max(...rows.map((row) => Number(row.at) - start + elapsed(row)))
  const scale = Math.max(total, 1)
  const request = rows.find((row) =>
    !row.parent && /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) /.test(title(row)) && typeof row.durationMs === "number"
  )
  const response = request ? Number(request.at) - start + elapsed(request) : total
  const later = rows.filter((row) => Number(row.at) - start > response)
  const databaseStats = typeof current.database === "object" && current.database ? fields(current.database) : []
  const ticks = [0, 1, 2, 3, 4]
  const attributes = fields(current).filter(([key, value]) =>
    !["database", "id"].includes(key) && (key + " " + display(key, value)).toLowerCase().includes(query.toLowerCase())
  )
  const columns = "grid gap-3 items-center px-4 " +
    (wide ? "grid-cols-[minmax(270px,50%)_1fr_68px]" : "grid-cols-[minmax(172px,36%)_1fr_68px]")

  return (
    <section aria-label="Trace waterfall" className="border-t border-hairline tabular-nums">
      <header className="flex flex-wrap items-center gap-3 px-4 py-2 text-fg-muted text-xs">
        <span className="text-fg font-medium">Waterfall</span>
        <span className="text-fg font-mono">
          {rows.some((row) => typeof row.durationMs === "number") ? display("durationMs", total) : "Duration unknown"}
        </span>
        {request && <span>HTTP request {display("durationMs", elapsed(request))}</span>}
        {!!later.length && <span>{later.length} started after response</span>}
        <span>{rows.length} spans</span>
        <span>{rows.filter((row) => /error|fail|^2$/i.test(state(row))).length} failed</span>
        {!sort && children.size > 0 && (
          <button
            className="ml-auto rounded-md px-2 py-1 hover:bg-hover"
            onClick={() => setFolds(folds.size ? new Set() : new Set(children.keys()))}
          >
            {folds.size ? "Expand all" : "Collapse all"}
          </button>
        )}
        <button
          className=" rounded-md px-2 py-1 hover:bg-hover aria-pressed:bg-selected"
          aria-pressed={sort}
          onClick={() => setSort(sort ? "off" : "on")}
        >
          Longest first
        </button>
        {!!databaseSpans.length && (
          <button
            className="rounded-md px-2 py-1 hover:bg-hover aria-pressed:bg-selected"
            aria-pressed={database}
            onClick={() => setDatabase(database ? "off" : "on")}
          >
            Database
          </button>
        )}
        <button
          aria-pressed={zoom}
          onClick={() => setZoom(zoom ? "off" : "on")}
          className="rounded-md border border-hairline px-2 py-1 hover:bg-hover"
        >
          {zoom ? "Fit width" : "Zoom in"}
        </button>
        <button
          className="rounded-md px-2 py-1 hover:bg-hover aria-pressed:bg-selected"
          aria-pressed={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          Inspector
        </button>
      </header>
      <div className={expanded ? "grid @min-[920px]:grid-cols-[minmax(0,1fr)_minmax(286px,28%)]" : "grid grid-cols-1"}>
        <div className="min-w-0 max-h-[50dvh] overflow-auto @min-[920px]:h-[calc(100dvh-234px)] @min-[920px]:max-h-none">
          <div className={zoom ? "min-w-[max(160%,980px)]" : "min-w-[560px]"}>
            <div className={columns + " h-11 bg-panel/40 text-xs text-fg-muted"}>
              <span className="font-mono">{new Date(start).toISOString().slice(11, 23)} UTC</span>
              <div
                className="relative h-7 rounded-sm border border-hairline bg-field overflow-hidden"
                aria-label="Full trace overview"
              >
                {rows.map((row, i) => (
                  <span
                    key={i}
                    className={row === current ? "absolute bg-amber-400 z-10" : "absolute bg-sky-500"}
                    style={{
                      top: i / rows.length * 94 + "%",
                      height: Math.max(1, 24 / rows.length),
                      left: (Number(row.at) - start) / scale * 100 + "%",
                      width: elapsed(row) / scale * 100 + "%",
                      minWidth: 1
                    }}
                  />
                ))}
              </div>
              <span className="text-right">{spans.length} shown</span>
            </div>
            <div
              className={columns + " sticky top-0 z-10 h-9 border-y border-hairline bg-panel text-[11px] text-fg-muted"}
            >
              <button className="text-left hover:text-fg" aria-pressed={wide} onClick={() => setWide(!wide)}>
                {wide ? "Compact names ←" : "Operation →"}
              </button>
              <div className="flex justify-between">
                {ticks.map((tick) => <span key={tick}>{Number((tick * total / 4).toFixed(2))} ms</span>)}
              </div>
              <span className="text-right">Duration</span>
            </div>
            {spans.map((row, index) => {
              let parent = row.parent ? parents.get(row.parent) : undefined
              const ancestors = new Set<Entry>()
              while (parent && !ancestors.has(parent) && ancestors.size < 6) {
                ancestors.add(parent)
                parent = parent.parent ? parents.get(parent.parent) : undefined
              }
              const failed = /error|fail|^2$/i.test(state(row))

              const count = children.get(row.span)?.length ?? 0
              return (
                <div key={String(row.span) + index} className="relative">
                  {!sort &&
                    [...ancestors].map((ancestor, depth) => (
                      <span
                        key={String(ancestor.span)}
                        aria-hidden
                        className="absolute inset-y-0 border-l border-icon/30 pointer-events-none"
                        style={{ left: 20 + depth * 13 }}
                      />
                    ))}
                  {!sort && ancestors.size > 0 && (
                    <span
                      aria-hidden
                      className="absolute top-1/2 w-3 border-t border-icon/30 pointer-events-none"
                      style={{ left: 20 + (ancestors.size - 1) * 13 }}
                    />
                  )}
                  {count > 0 && !sort && (
                    <button
                      type="button"
                      aria-label={(folds.has(row.span) ? "Expand " : "Collapse ") + title(row)}
                      aria-expanded={!folds.has(row.span)}
                      className="absolute z-[1] top-1/2 -translate-y-1/2 min-w-4 h-4 px-0.5 text-[10px] text-fg-muted rounded border border-hairline bg-panel hover:text-fg"
                      style={{ left: 12 + ancestors.size * 13 }}
                      onClick={() => {
                        const next = new Set(folds)
                        if (next.has(row.span)) next.delete(row.span)
                        else next.add(row.span)
                        setFolds(next)
                      }}
                    >
                      {folds.has(row.span) ? "+" : count}
                    </button>
                  )}
                  <button
                    aria-pressed={current === row}
                    onClick={() => {
                      select(row)
                      setExpanded(true)
                      setQuery("")
                      setPanel("Fields")
                    }}
                    className={columns +
                      " w-full focus-ring focus-visible:-outline-offset-1 text-left h-8 hover:bg-hover active:bg-pressed aria-pressed:bg-selected"}
                  >
                    <span
                      className="truncate text-xs"
                      style={{ paddingLeft: (sort ? 0 : ancestors.size * 13) + 18 }}
                      title={title(row)}
                    >
                      <span
                        className={"inline-block size-2 mr-2 rounded-[1px] " +
                          (failed ? "bg-danger" : row.database ? "bg-teal-500" : "bg-sky-500")}
                      />
                      {title(row)} <span className="text-[11px] text-fg-muted">{String(row.app ?? "")}</span>
                    </span>
                    <span className="relative h-full bg-[linear-gradient(to_right,var(--color-hairline)_1px,transparent_1px)] bg-size-[25%_100%]">
                      {!!later.length && (
                        <i
                          title="Request ended"
                          className="absolute inset-y-0 border-l border-dashed border-icon"
                          style={{ left: response / scale * 100 + "%" }}
                        />
                      )}
                      <span
                        className={"absolute top-1/2 h-2.5 min-w-px -translate-y-1/2 rounded-[1px] " +
                          (failed
                            ? "bg-danger"
                            : row === request
                            ? "bg-sky-500"
                            : row.database || title(row).startsWith("PostgreSQL ")
                            ? "bg-teal-500/80"
                            : "bg-sky-500")}
                        style={{
                          left: (Number(row.at) - start) / scale * 100 + "%",
                          width: elapsed(row) / scale * 100 + "%"
                        }}
                      />
                    </span>
                    <span className="text-right text-xs text-fg-muted">{display("durationMs", row.durationMs)}</span>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
        {expanded && (
          <div className="min-w-0 mx-4 mt-5 mb-16 rounded-lg border border-hairline bg-panel/50 p-4 @min-[920px]:m-0 @min-[920px]:rounded-none">
            <div className="mb-4 flex items-center justify-between gap-2 text-xs text-fg-muted">
              Span <Identifier value={String(current.span ?? current.id)} />
            </div>
            <h3 className="mb-3 font-medium wrap-anywhere">
              {title(current)} <span className="ml-2 text-fg-muted">{state(current)}</span>
            </h3>
            <p className="mb-4 text-xs text-fg-muted">
              Start offset {display("durationMs", Number(current.at) - start)}
              {later.includes(current) ? " (after response)" : ""}
            </p>
            <div className="mb-3 flex gap-4 border-b border-hairline text-xs">
              {["Fields", "Logs", "Related spans"].map((tab) => (
                <button
                  key={tab}
                  className="py-2 border-b border-transparent text-fg-muted aria-pressed:border-fg aria-pressed:text-fg"
                  aria-pressed={panel === tab}
                  onClick={() => setPanel(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>
            {panel === "Logs" ?
              <TraceLogs current={current} /> :
              panel === "Related spans" ?
              (
                <div className="grid gap-2 text-xs">
                  {[parents.get(current.parent), ...children.get(current.span) ?? []].filter((item): item is Entry =>
                    !!item
                  ).map((item) => (
                    <button
                      key={String(item.span)}
                      className="grid gap-1 text-left rounded-md p-2 hover:bg-hover"
                      onClick={() => {
                        setFolds(new Set())
                        select(item)
                        setPanel("Fields")
                      }}
                    >
                      <span className="text-fg-muted">
                        {item.span === current.parent ? "Parent" : "Child"} · {display("durationMs", item.durationMs)}
                      </span>
                      {title(item)}
                    </button>
                  ))}
                  {!parents.has(current.parent) && !children.has(current.span) && "No related spans"}
                </div>
              ) :
              (
                <>
                  <SearchField
                    aria-label="Filter span fields"
                    placeholder="Filter fields"
                    value={query}
                    onValueChange={setQuery}
                  />
                  <h4 className="mt-4 mb-3 text-xs font-medium">Fields · {attributes.length}</h4>
                  <dl className="grid gap-3 text-xs">
                    {attributes.map((
                      [key, value]
                    ) => (
                      <div key={key} className="grid gap-1">
                        <dt className="text-fg-muted capitalize">{key === "durationMs" ? "Duration" : key}</dt>
                        <dd className="font-mono wrap-anywhere">
                          {key === "at" ? new Date(Number(value)).toISOString() : display(key, value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {databaseStats.length > 0 && (
                    <section className="mt-5 border-t border-hairline pt-4">
                      <h4 className="mb-3 font-medium">Database queries</h4>
                      <dl className="grid grid-cols-2 gap-3">
                        {databaseStats.map(([key, value]) => (
                          <div key={key}>
                            <dt className="text-xs text-fg-muted">
                              {key === "totalMs"
                                ? "Total time"
                                : key === "maxMs"
                                ? "Slowest query"
                                : key === "count"
                                ? "Queries"
                                : "Failed"}
                            </dt>
                            <dd className="mt-1 text-base">{display(key, value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  )}
                </>
              )}
          </div>
        )}
      </div>
    </section>
  )
}

function TraceLogs({ current }: { current: Entry }) {
  const { operator, view, href } = useScreen()
  const { result, refresh } = useQuery(
    operator.list({ ...view, page: "logs", id: "", before: "", trace: String(current.trace ?? view.id) })
  )
  if (result._tag === "Failure") return <button onClick={refresh}>Retry logs</button>
  if (result._tag !== "Success") return <p>Loading logs…</p>
  const entries = result.value.filter((row) =>
    current.trace && row.trace === current.trace && (!row.span || row.span === current.span)
  )
  return (
    <div className="grid gap-2 text-xs">
      <a
        className="font-medium text-accent hover:underline"
        href={href("logs") + "&trace=" + encodeURIComponent(String(current.trace ?? view.id))}
      >
        All logs in trace ({result.value.length}) →
      </a>
      {entries.length
        ? entries.map((row) => (
          <a
            key={String(row.id)}
            href={href("logs", String(row.id)) + "&trace=" + encodeURIComponent(String(current.trace ?? view.id))}
            className="rounded-md p-2 hover:bg-hover"
          >
            <span className="block text-fg-muted">{display("at", row.at)} · {state(row)}</span>
            {title(row)}
          </a>
        ))
        : "No matching logs in this window."}
    </div>
  )
}
