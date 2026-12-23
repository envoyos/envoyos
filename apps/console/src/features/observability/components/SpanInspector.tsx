/**
 * Measurements and correlations for the selected trace operation.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SearchField } from "@envoyos/ui/search-field"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { title } from "../../../lib/displayRecord.ts"
import { display, fields } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { outcomeKind } from "../model/outcome.ts"
import type { Signal } from "../model/signal.ts"
import { spanTiming } from "../model/spanTiming.ts"
import { TraceLogs } from "./TraceLogs.tsx"

const databaseLabels: Record<string, string> = {
  totalMs: "Total time",
  maxMs: "Slowest query",
  count: "Queries",
  failed: "Failed"
}

/**
 * Use the full trace for timing even when the waterfall shows only search results.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SpanInspector({ current, rows, visible, start, afterResponse, navigate }: {
  current: Signal
  rows: ReadonlyArray<Signal>
  visible: ReadonlyArray<Signal>
  start: number
  afterResponse: boolean
  navigate: (span: Signal) => void
}) {
  const format = useFormat()
  const [panel, setPanel] = useState("Fields")
  const [query, setQuery] = useState("")
  const parent = current.parent ? rows.find((row) => row.span === current.parent) : undefined
  const children = current.span ? rows.filter((row) => row.parent === current.span && row !== current) : []
  const timing = spanTiming(current, children)
  const related = parent ? [parent, ...children] : children
  const search = query.trim().toLowerCase()
  const matches = (key: string, value: unknown) =>
    (key + " " + display(key, value, format)).toLowerCase().includes(search)
  const attributes = fields(current).filter(([key, value]) => !["database", "id"].includes(key) && matches(key, value))
  const database = typeof current.database === "object" && current.database
    ? fields(current.database).filter(([key, value]) => matches("database " + key + " " + databaseLabels[key], value))
    : []

  return (
    <aside
      aria-label="Span inspector"
      className="min-w-0 mx-3 mt-4 mb-16 rounded-lg border border-hairline bg-panel/50 text-xs @min-[920px]:m-0 @min-[920px]:rounded-none @min-[920px]:border-y-0 @min-[920px]:border-r-0 @min-[920px]:max-h-[calc(100dvh-234px)] @min-[920px]:overflow-auto"
    >
      <header className="flex items-center justify-between gap-2 border-b border-hairline bg-panel px-4 h-11">
        <span className="text-fg-muted">Span</span>
        <Identifier value={String(current.span ?? current.id)} />
      </header>
      <div className="grid gap-3 p-4">
        <div>
          <h3 className="font-mono text-[13px] font-medium wrap-anywhere">{title(current)}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted wrap-anywhere">
            <StatusValue name={current.outcome} kind={outcomeKind(current.outcome)} />
            {typeof current.app === "string" && <AppLabel app={current.app} />}
            {typeof current.service === "string" && current.service !== "all" && (
              <span title={current.service}>{humanize(current.service)}</span>
            )}
          </div>
          {typeof current.reason === "string" && <p className="mt-2 text-warning-fg wrap-anywhere">{current.reason}</p>}
        </div>
        <dl className="grid grid-cols-2 gap-2">
          <div>
            <dt className="text-fg-muted">Start offset</dt>
            <dd className="mt-1">{display("durationMs", Number(current.at) - start, format)}</dd>
          </div>
          <div>
            <dt className="text-fg-muted">Duration</dt>
            <dd className="mt-1">{display("durationMs", current.durationMs, format)}</dd>
          </div>
        </dl>
        {afterResponse && <p className="text-warning-fg">Started after the response</p>}
        {children.length > 0 && timing && (
          <div title="Self time excludes the union of recorded child spans. Missing spans may overstate it.">
            <div className="h-1.5 rounded-full overflow-hidden bg-teal-500/80">
              <div
                className="h-full bg-sky-500"
                style={{ width: (timing.duration ? timing.self / timing.duration : 0) * 100 + "%" }}
              />
            </div>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-fg-muted">
              <span>
                <i className="inline-block mr-1 size-2 rounded-sm bg-sky-500" />Self{" "}
                {display("durationMs", timing.self, format)}
              </span>
              <span>
                <i className="inline-block mr-1 size-2 rounded-sm bg-teal-500" />Children{" "}
                {display("durationMs", timing.covered, format)}
              </span>
            </p>
          </div>
        )}
      </div>
      <div className="flex gap-4 overflow-x-auto whitespace-nowrap px-4 border-b border-hairline">
        {["Fields", "Logs", "Related spans"].map((tab) => (
          <button
            key={tab}
            className="py-2 focus-ring motion-safe:transition-colors border-b border-transparent text-fg-muted hover:text-fg aria-pressed:border-fg aria-pressed:text-fg"
            aria-pressed={panel === tab}
            onClick={() => setPanel(tab)}
          >
            {tab}
          </button>
        ))}
      </div>
      <div className="p-4">
        {panel === "Logs" ? <TraceLogs current={current} /> : panel === "Related spans" ?
          (
            <div className="grid gap-2">
              {related.map((item) => (
                <button
                  key={String(item.span ?? item.id)}
                  disabled={!visible.includes(item)}
                  className="grid gap-1 text-left rounded-md p-2 enabled:hover:bg-hover disabled:text-fg-muted wrap-anywhere"
                  onClick={() => navigate(item)}
                >
                  <span className="flex justify-between gap-2 text-fg-muted">
                    <span>{item === parent ? "Parent" : "Child"}</span>
                    <span className="tabular-nums">{display("durationMs", item.durationMs, format)}</span>
                  </span>
                  {title(item)}
                  {!visible.includes(item) && <span className="text-fg-muted">Hidden by filter</span>}
                </button>
              ))}
              {!!current.parent && !parent && <p className="text-warning-fg">Parent missing from this trace.</p>}
              {!current.parent && !related.length && "No related spans"}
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
              {!database.length && !attributes.length && <p className="mt-4 text-fg-muted">No matching fields</p>}
              {!!database.length && (
                <details open className="mt-4 border-b border-hairline pb-4">
                  <summary className="font-medium">Database queries</summary>
                  <dl className="mt-3 grid grid-cols-2 gap-3">
                    {database.map(([key, value]) => (
                      <div key={key}>
                        <dt className="text-fg-muted">{databaseLabels[key] ?? humanize(key)}</dt>
                        <dd className="mt-1 text-sm">{display(key, value, format)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
              {!!attributes.length && (
                <details open className="mt-4">
                  <summary className="font-medium">Fields ({attributes.length})</summary>
                  <dl className="mt-3 grid gap-3">
                    {attributes.map(([key, value]) => (
                      <div key={key} className="grid min-w-0 gap-1">
                        <dt className="text-fg-muted" title={key}>
                          {key === "durationMs" ? "Duration" : humanize(key)}
                        </dt>
                        <dd className="font-mono wrap-anywhere min-w-0">
                          {key === "at" ?
                            (
                              <time
                                dateTime={new Date(Number(value)).toISOString()}
                                title={new Date(Number(value)).toISOString()}
                              >
                                {format.dateTime(Number(value), { seconds: true })}
                              </time>
                            ) :
                            /Id$|^(trace|parent|span)$/.test(key)
                            ? <Identifier value={String(value)} />
                            : display(key, value, format)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </>
          )}
      </div>
    </aside>
  )
}
