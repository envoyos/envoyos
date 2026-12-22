/**
 * Time-aligned operations in a single distributed trace.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react-host/Preferences"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import { ChevronLeftIcon, ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { title } from "../../../lib/displayRecord.ts"
import { display } from "../../../lib/displayValue.ts"
import { moveSpan, useSpanSelection } from "../hooks/useSpanSelection.ts"
import { outcome } from "../model/outcome.ts"
import type { Signal, Signals } from "../model/signal.ts"
import { SpanInspector } from "./SpanInspector.tsx"

function elapsed(row: Signal) {
  return row.durationMs === null ? 0 : Math.max(0, row.durationMs)
}

const failed = (row: Signal) => outcome(row.outcome) === "failed"

/**
 * Keep the scale independent of search and show missing timings as unknown.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Waterfall({ trace: { rows, truncated }, visible }: {
  trace: Signals
  visible: ReadonlyArray<Signal>
}) {
  const format = useFormat()
  const { selected, select } = useSpanSelection()
  const [sortValue, setSort] = usePreference("traces.sort", "off")
  const sort = sortValue === "on"
  const [databaseValue, setDatabase] = usePreference("traces.database", "off")
  const database = databaseValue === "on"
  const databaseSpans = visible.filter((row) => row.database || title(row).startsWith("PostgreSQL "))
  const subset = database && databaseSpans.length ? databaseSpans : visible

  const [zoomValue, setZoom] = usePreference("traces.zoom", "off")
  const zoom = zoomValue === "on"
  const [expanded, setExpanded] = useState(true)
  const [wide, setWide] = useState(false)
  const [folds, setFolds] = useState<ReadonlySet<unknown>>(new Set())

  const children = new Map<unknown, Array<Signal>>()
  const ordered = subset.toSorted((a, b) => Number(a.at) - Number(b.at))
  const ids = new Set(ordered.map((row) => row.span).filter(Boolean))
  for (const row of ordered) {
    if (!row.parent || !ids.has(row.parent)) continue

    const group = children.get(row.parent) ?? []
    group.push(row)
    children.set(row.parent, group)
  }

  const spans: Array<Signal> = []
  const visited = new Set<Signal>()
  const branches = new Map<Signal, ReadonlyArray<boolean>>()
  function visit(row: Signal, path: ReadonlyArray<boolean> = [], hidden = false) {
    if (visited.has(row)) return

    visited.add(row)
    if (!hidden) {
      branches.set(row, path)
      spans.push(row)
    }

    const group = children.get(row.span)
    group?.forEach((child, index) => {
      visit(child, [...path, index < group.length - 1], hidden || folds.has(row.span))
    })
  }

  if (sort) spans.push(...ordered.toSorted((a, b) => elapsed(b) - elapsed(a)))
  else {
    for (const row of ordered) if (!row.parent || !ids.has(row.parent)) visit(row)
    for (const row of ordered) visit(row)
  }

  if (!spans.length) return <p className="p-4 text-fg-muted">No matching spans</p>

  const current = spans.find((row) => String(row.span ?? row.id) === selected) ??
    spans.find(failed) ?? spans[0]
  const parents = new Map(rows.filter((row) => row.span).map((row) => [row.span, row]))
  const missing = rows.filter((row) => row.parent && !parents.has(row.parent)).length
  const skew = rows.some((row) => row.parent && Number(parents.get(row.parent)?.at) > Number(row.at))
  const start = Math.min(...rows.map((row) => Number(row.at)))
  const total = Math.max(...rows.map((row) => Number(row.at) - start + elapsed(row)))
  const scale = Math.max(total, 1)
  const request = rows.find((row) =>
    !row.parent && /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) /.test(title(row)) && typeof row.durationMs === "number"
  )
  const response = request ? Number(request.at) - start + elapsed(request) : total
  const later = rows.filter((row) => Number(row.at) - start > response)
  const ticks = [0, 1, 2, 3, 4]
  const selectedStart = (Number(current.at) - start) / scale * 100
  const selectedWidth = elapsed(current) / scale * 100
  const columns = "grid gap-3 items-center px-4 " +
    (wide ? "grid-cols-[minmax(270px,50%)_1fr_68px]" : "grid-cols-[minmax(172px,36%)_1fr_68px]")

  return (
    <section aria-label="Trace waterfall" className="border-y border-hairline tabular-nums">
      <header className="flex flex-wrap items-center gap-2 px-4 py-2 text-fg-muted text-xs border-b border-hairline [&_button]:min-h-7 [&_button]:hover:text-fg [&_button[aria-pressed=true]]:text-fg">
        <span className="text-fg font-medium">Waterfall</span>
        <span className="text-fg font-mono">
          {rows.some((row) => typeof row.durationMs === "number")
            ? display("durationMs", total, format)
            : "Duration unknown"}
        </span>
        {request && <span>HTTP request {display("durationMs", elapsed(request), format)}</span>}
        {!!later.length && <span>{later.length} started after response</span>}
        <span>{rows.length} {rows.length === 1 ? "span" : "spans"}</span>
        {skew && (
          <span className="text-warning-fg">A child span starts before its parent. Check the server clocks.</span>
        )}
        {truncated && <span className="text-warning-fg">Showing the first {rows.length} spans</span>}
        {!!missing && <span className="text-warning-fg">{missing} without a recorded parent</span>}
        <span>{rows.filter(failed).length} failed</span>
        {!sort && children.size > 0 && (
          <button
            className="ml-auto min-w-24 rounded-md px-2 py-1 hover:bg-hover"
            onClick={() => setFolds(folds.size ? new Set() : new Set(children.keys()))}
          >
            {folds.size ? "Expand all" : "Collapse all"}
          </button>
        )}
        <button
          className="rounded-md px-2 py-1 hover:bg-hover aria-pressed:bg-selected"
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
          className="min-w-20 rounded-md border border-hairline px-2 py-1 hover:bg-hover"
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
              <time
                className="font-mono"
                dateTime={new Date(start).toISOString()}
                title={new Date(start).toISOString()}
              >
                {format.time(start, { seconds: true })}
              </time>
              <div
                role="img"
                className="relative h-7 rounded-sm border border-hairline bg-field overflow-hidden"
                aria-label="Full trace overview"
              >
                {rows.map((row, position) => (
                  <span
                    key={position}
                    className={row === current ? "absolute bg-amber-400 z-10" : "absolute bg-sky-500"}
                    style={{
                      top: position / rows.length * 94 + "%",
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
              <span className="flex items-center gap-1">
                Operation
                <IconButton
                  aria-label={wide ? "Narrow operation column" : "Widen operation column"}
                  onClick={() => setWide(!wide)}
                >
                  {wide ? <ChevronLeftIcon size={14} /> : <ChevronRightIcon size={14} />}
                </IconButton>
              </span>
              <div className="relative h-full">
                {ticks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute top-1/2 whitespace-nowrap font-mono text-[11px]"
                    style={{
                      left: tick * 25 + "%",
                      transform: "translate(-" + (tick === 0 ? 0 : tick === 4 ? 100 : 50) + "%, -50%)"
                    }}
                  >
                    {format.duration(tick * total / 4)}
                  </span>
                ))}
              </div>
              <span className="text-right">Duration</span>
            </div>
            {spans.map((row, index) => {
              const branch = branches.get(row) ?? []
              // Six levels fit at full width; deeper trees shrink the step so every level keeps its guide line.
              const step = branch.length > 6 ? 78 / branch.length : 13
              const error = failed(row)

              const count = children.get(row.span)?.length ?? 0
              return (
                <div key={String(row.span) + index} className="relative">
                  {branch.map((continues, depth) => (
                    <span
                      key={depth}
                      aria-hidden
                      className={"absolute pointer-events-none border-icon/30 " + (
                        depth === branch.length - 1
                          ? "top-0 h-1/2 w-3 border-l border-b"
                          : continues
                          ? "inset-y-0 border-l"
                          : ""
                      )}
                      style={{ left: 20 + depth * step }}
                    >
                      {continues && depth === branch.length - 1 && (
                        <span className="absolute top-full h-full -left-px border-l border-icon/30" />
                      )}
                    </span>
                  ))}
                  {count > 0 && !sort && (
                    <button
                      type="button"
                      aria-label={(folds.has(row.span) ? "Expand " : "Collapse ") + title(row)}
                      aria-expanded={!folds.has(row.span)}
                      className="absolute z-[1] top-1/2 -translate-y-1/2 min-w-4 h-4 px-0.5 text-[10px] text-fg-muted rounded border border-hairline bg-panel hover:text-fg"
                      style={{ left: 12 + branch.length * step }}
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
                    data-span-index={index}
                    tabIndex={current === row ? 0 : -1}
                    aria-keyshortcuts="ArrowUp ArrowDown Home End ArrowLeft ArrowRight"
                    onKeyDown={(event) => moveSpan(event, { spans, index, sort, count, folds, setFolds })}
                    onClick={() => {
                      select(row)
                      setExpanded(true)
                    }}
                    className={columns +
                      " w-full focus-ring focus-visible:-outline-offset-1 text-left h-8 hover:bg-hover motion-safe:transition-colors active:bg-pressed aria-pressed:bg-selected"}
                  >
                    <span
                      className="truncate text-xs"
                      style={{ paddingLeft: (sort ? 0 : branch.length * step) + 18 }}
                      title={[title(row), row.app, row.service].filter(Boolean).join(", ")}
                    >
                      <span
                        className={"inline-block size-2 mr-2 rounded-[1px] " +
                          (error ? "bg-danger" : row.database ? "bg-teal-500" : "bg-sky-500")}
                      />
                      {title(row)}{" "}
                      <span className="text-[11px] text-fg-muted">
                        {[row.app, row.service].filter((value) => value && value !== "all").join(", ")}
                      </span>
                    </span>
                    <span className="relative h-full bg-[linear-gradient(to_right,var(--color-hairline)_1px,transparent_1px)] bg-size-[25%_100%]">
                      <span
                        aria-hidden
                        className="absolute inset-y-0 border-x border-sky-500/20 bg-sky-500/5"
                        style={{ left: selectedStart + "%", width: selectedWidth + "%" }}
                      />
                      {!!later.length && (
                        <i
                          title="Request ended"
                          className="absolute inset-y-0 border-l border-dashed border-icon"
                          style={{ left: response / scale * 100 + "%" }}
                        />
                      )}
                      <span
                        title={title(row) + " starts at +" + display("durationMs", Number(row.at) - start, format) +
                          " and lasts " +
                          display("durationMs", row.durationMs, format)}
                        className={"absolute top-1/2 h-2.5 min-w-px -translate-y-1/2 rounded-[1px] " +
                          (error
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
                    <span className="text-right text-xs text-fg-muted">
                      {display("durationMs", row.durationMs, format)}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>
        </div>
        {expanded && (
          <SpanInspector
            key={String(current.span ?? current.id)}
            current={current}
            rows={rows}
            visible={visible}
            start={start}
            afterResponse={later.includes(current)}
            navigate={(row) => {
              setFolds(new Set())
              if (database && !databaseSpans.includes(row)) setDatabase("off")
              select(row)
            }}
          />
        )}
      </div>
    </section>
  )
}
