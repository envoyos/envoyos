/**
 * Time-aligned operations in a single distributed trace.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Preferences"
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
  const spans = subset.toSorted((a, b) => sort ? elapsed(b) - elapsed(a) : Number(a.at) - Number(b.at))
  const current = spans.find((row) => String(row.span ?? row.id) === selected) ??
    spans.find((row) => /error|fail|^2$/i.test(state(row))) ?? spans[0]!
  const parents = new Map(rows.map((row) => [row.span, row]))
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
  const columns = "grid grid-cols-[minmax(115px,32%)_1fr_76px] gap-3 items-center px-4"

  return (
    <section aria-label="Trace waterfall" className="border-t border-hairline tabular-nums">
      <header className="flex flex-wrap items-center gap-3 px-4 py-4 text-fg-muted text-xs">
        <span className="text-fg text-sm font-medium">
          {rows.some((row) => typeof row.durationMs === "number") ? display("durationMs", total) : "Duration unknown"}
        </span>
        {request && <span>HTTP request {display("durationMs", elapsed(request))}</span>}
        {!!later.length && <span>{later.length} started after response</span>}
        <span>{rows.length} spans</span>
        <span>{rows.filter((row) => /error|fail|^2$/i.test(state(row))).length} failed</span>
        <button
          className="ml-auto rounded-md px-2 py-1 hover:bg-hover aria-pressed:bg-selected"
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
      </header>
      <div className="grid items-start @min-[920px]:grid-cols-[minmax(0,1fr)_310px]">
        <div className="max-h-[50dvh] overflow-auto @min-[920px]:max-h-[calc(100dvh-240px)]">
          <div className={zoom ? "min-w-[max(160%,980px)]" : "min-w-[510px]"}>
            <div
              className={columns + " sticky top-0 z-10 h-9 border-y border-hairline bg-panel text-[11px] text-fg-muted"}
            >
              Operation<div className="flex justify-between">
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

              return (
                <button
                  key={String(row.span) + index}
                  aria-pressed={current === row}
                  onClick={() => select(row)}
                  className={columns +
                    " w-full focus-ring focus-visible:-outline-offset-1 text-left border-b border-hairline/60 h-10 hover:bg-hover active:bg-pressed aria-pressed:bg-selected"}
                >
                  <span className="truncate text-xs" style={{ paddingLeft: ancestors.size * 10 }} title={title(row)}>
                    {ancestors.size > 0 ? "↳ " : ""}
                    {title(row)}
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
                      className={"absolute top-1/2 h-2.5 min-w-px -translate-y-1/2 rounded-[3px] " +
                        (failed
                          ? "bg-danger"
                          : row === request
                          ? "bg-accent-solid"
                          : row.database || title(row).startsWith("PostgreSQL ")
                          ? "bg-teal-500/80"
                          : "bg-accent-solid")}
                      style={{
                        left: (Number(row.at) - start) / scale * 100 + "%",
                        width: elapsed(row) / scale * 100 + "%"
                      }}
                    />
                  </span>
                  <span className="text-right text-xs text-fg-muted">{display("durationMs", row.durationMs)}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="min-w-0 mx-4 mt-5 mb-16 rounded-lg border border-hairline bg-panel/50 p-4 @min-[920px]:m-0 @min-[920px]:rounded-none">
          <h3 className="mb-3 font-medium wrap-anywhere">
            {title(current)} <span className="ml-2 text-fg-muted">{state(current)}</span>
          </h3>
          <p className="mb-4 text-xs text-fg-muted">
            Start offset {display("durationMs", Number(current.at) - start)}
            {later.includes(current) ? " (after response)" : ""}
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-xs">
            {fields(current).filter(([key]) => !["operation", "outcome", "id", "database"].includes(key)).map((
              [key, value]
            ) => (
              <div key={key} className="contents">
                <dt className="text-fg-muted capitalize">{key === "durationMs" ? "Duration" : key}</dt>
                <dd className="wrap-anywhere">{display(key, value)}</dd>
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
        </div>
      </div>
    </section>
  )
}
