/**
 * The selected step of a trace: what it was, how it ended and how long it took, with the rest folded.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { SearchField } from "@envoyos/ui/search-field"
import { type ReactNode, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { display, fields } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { outcomeKind } from "../model/outcome.ts"
import type { Signal } from "../model/signal.ts"
import { spanTiming } from "../model/spanTiming.ts"
import { StepFieldList } from "./StepFieldList.tsx"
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
export function StepDetails({ current, rows, visible, start, afterResponse, navigate }: {
  current: Signal
  rows: ReadonlyArray<Signal>
  visible: ReadonlyArray<Signal>
  start: number
  afterResponse: boolean
  navigate: (step: Signal) => void
}) {
  const format = useFormat()
  const [query, setQuery] = useState("")
  const parent = current.parent ? rows.find((row) => row.span === current.parent) : undefined
  const children = current.span ? rows.filter((row) => row.parent === current.span && row !== current) : []
  const timing = spanTiming(current, children)
  const related = parent ? [parent, ...children] : children
  const database = typeof current.database === "object" && current.database ? fields(current.database) : []
  const attributes = fields(current).filter(([key]) => key !== "database" && key !== "id")

  return (
    <aside
      aria-label="Step details"
      className="min-w-0 border-t border-hairline bg-panel/50 text-[13px] @min-[920px]:border-t-0 @min-[920px]:border-l @min-[920px]:max-h-[calc(100dvh-140px)] @min-[920px]:overflow-auto"
    >
      <div className="grid gap-4 p-4">
        <div>
          <h3 className="font-medium wrap-anywhere">{current.operation}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-muted wrap-anywhere">
            <StatusValue name={current.outcome || "Unknown"} kind={outcomeKind(current.outcome)} />
            {typeof current.app === "string" && <AppLabel app={current.app} />}
          </div>
          {typeof current.reason === "string" && <p className="mt-2 text-danger-fg wrap-anywhere">{current.reason}</p>}
          {afterResponse && <p className="mt-2 text-fg-muted">Began after the request was answered</p>}
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <Measure label="Started after">{display("durationMs", Number(current.at) - start, format)}</Measure>
          <Measure label="Took">{display("durationMs", current.durationMs, format)}</Measure>
          {database.map(([key, value]) => (
            <Measure key={key} label={databaseLabels[key] ?? humanize(key)}>{display(key, value, format)}</Measure>
          ))}
        </dl>
        {children.length > 0 && timing && (
          <div title="Its own time leaves out the steps inside it. A step that was not recorded counts as its own time.">
            <div className="h-1.5 rounded-full overflow-hidden bg-teal-500">
              <div
                className="h-full bg-accent-solid"
                style={{ width: (timing.duration ? timing.self / timing.duration : 0) * 100 + "%" }}
              />
            </div>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
              <span>
                <i className="inline-block mr-1.5 size-2 rounded-sm bg-accent-solid" />Itself{" "}
                {display("durationMs", timing.self, format)}
              </span>
              <span>
                <i className="inline-block mr-1.5 size-2 rounded-sm bg-teal-500" />Steps inside{" "}
                {display("durationMs", timing.covered, format)}
              </span>
            </p>
          </div>
        )}
      </div>
      <div className="grid gap-1.5 border-t border-hairline px-4 py-3">
        <Disclosure label="Logs">
          <TraceLogs current={current} />
        </Disclosure>
        {(related.length > 0 || !!current.parent) && (
          <Disclosure label="Related steps" trailing={related.length || undefined}>
            <div className="grid gap-1 pb-1">
              {related.map((item) => (
                <button
                  key={String(item.span ?? item.id)}
                  type="button"
                  disabled={!visible.includes(item)}
                  className="-mx-2 grid gap-0.5 rounded-md px-2 py-1.5 text-left wrap-anywhere focus-ring enabled:hover:bg-hover disabled:text-fg-muted"
                  onClick={() => navigate(item)}
                >
                  <span className="flex justify-between gap-2">
                    {item.operation}
                    <span className="shrink-0 text-fg-muted tabular-nums">
                      {display("durationMs", item.durationMs, format)}
                    </span>
                  </span>
                  <span className="text-xs text-fg-muted">
                    {item === parent ? "Started this step" : "Started by this step"}
                    {!visible.includes(item) && ", hidden by the search"}
                  </span>
                </button>
              ))}
              {!!current.parent && !parent && (
                <p className="text-fg-muted">The step that started this one was not recorded.</p>
              )}
            </div>
          </Disclosure>
        )}
        <Disclosure label="All fields" trailing={attributes.length}>
          <SearchField
            aria-label="Filter fields"
            placeholder="Filter fields"
            value={query}
            onValueChange={setQuery}
          />
          <StepFieldList attributes={attributes} query={query} />
        </Disclosure>
      </div>
    </aside>
  )
}

function Measure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  )
}
