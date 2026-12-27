/**
 * The steps of one trace on a shared time scale.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"

import { moveSpan, useSpanSelection } from "../hooks/useSpanSelection.ts"
import type { WaterfallView } from "../hooks/useWaterfallView.ts"
import { outcome } from "../model/outcome.ts"
import type { Signal, Signals } from "../model/signal.ts"
import { stepTree } from "../model/stepTree.ts"
import { elapsed, readsDatabase, traceTiming } from "../model/traceTiming.ts"
import { StepDetails } from "./StepDetails.tsx"
import { barColor, type TimeScale, waterfallColumns, WaterfallRow } from "./WaterfallRow.tsx"

/**
 * Keep the scale independent of search and show missing timings as unknown.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Waterfall({ trace: { rows, truncated }, visible, view }: {
  trace: Signals
  visible: ReadonlyArray<Signal>
  view: WaterfallView
}) {
  const { selected, select } = useSpanSelection()
  const { longestFirst, folds, setFolds, zoom, wide, details } = view

  const databaseSteps = visible.filter(readsDatabase)
  const shown = view.database && databaseSteps.length ? databaseSteps : visible
  const { steps, branches, children } = stepTree(shown, { longestFirst, folds })
  const current = steps.find((row) => String(row.span ?? row.id) === selected) ??
    steps.find((row) => outcome(row.outcome) === "failed") ?? steps[0]

  if (!current) return null

  const timing = traceTiming(rows)
  const scale = { start: timing.start, width: Math.max(timing.total, 1) }
  const { later } = timing
  const notes = [
    shown.length < rows.length && "Showing " + shown.length + " of " + rows.length + " steps.",
    truncated && "This trace is longer. Only its first " + rows.length + " steps are here.",
    timing.missing > 0 && counted(timing.missing, "step has", "steps have") + " no recorded parent.",
    timing.skewed && "A step begins before the one that started it. Check the server clocks.",
    later.length > 0 && counted(later.length, "step", "steps") + " began after the request was answered."
  ].filter((note) => note !== false)

  return (
    <section
      aria-label="Trace waterfall"
      className="mx-3 mb-6 overflow-hidden rounded-xl border border-hairline tabular-nums @min-[720px]:mx-[22px]"
    >
      {notes.length > 0 && (
        <p className="border-b border-hairline px-4 py-2 text-xs leading-5 text-fg-muted">{notes.join(" ")}</p>
      )}
      <div className={details ? "grid @min-[920px]:grid-cols-[minmax(0,1fr)_minmax(286px,28%)]" : "grid grid-cols-1"}>
        <div className="min-w-0 max-h-[60dvh] overflow-auto @min-[920px]:max-h-[calc(100dvh-140px)]">
          <div className={zoom ? "min-w-[max(160%,980px)]" : "@min-[560px]:min-w-[560px]"}>
            {zoom && <Overview rows={rows} current={current} scale={scale} wide={wide} />}
            <TimeAxis total={timing.total} wide={wide} />
            {steps.map((row, index) => {
              const count = children.get(row.span)?.length ?? 0

              return (
                <WaterfallRow
                  key={String(row.span) + index}
                  row={row}
                  index={index}
                  branch={branches.get(row) ?? []}
                  scale={scale}
                  wide={wide}
                  app={row.app && row.app !== timing.root?.app ? row.app : undefined}
                  selected={current}
                  fold={count > 0 && !longestFirst
                    ? {
                      closed: folds.has(row.span),
                      toggle: () => {
                        const next = new Set(folds)
                        if (!next.delete(row.span)) next.add(row.span)
                        setFolds(next)
                      }
                    }
                    : undefined}
                  mark={later.length ? timing.response : undefined}
                  onKeyDown={(event) =>
                    moveSpan(event, { spans: steps, index, sort: longestFirst, count, folds, setFolds })}
                  onSelect={() => {
                    select(row)
                    view.setDetails(true)
                  }}
                />
              )
            })}
          </div>
        </div>
        {details && (
          <StepDetails
            current={current}
            rows={rows}
            visible={visible}
            start={timing.start}
            afterResponse={later.includes(current)}
            navigate={(row) => {
              setFolds(new Set())
              if (view.database && !databaseSteps.includes(row)) view.setDatabase(false)
              select(row)
            }}
          />
        )}
      </div>
    </section>
  )
}

const counted = (count: number, one: string, many: string) => count + " " + (count === 1 ? one : many)

function TimeAxis({ total, wide }: { total: number; wide: boolean }) {
  const format = useFormat()

  return (
    <div
      className={waterfallColumns(wide) +
        " sticky top-0 z-10 h-9 border-b border-hairline bg-panel text-xs text-fg-muted"}
    >
      <span>Step</span>
      <div className="relative h-full">
        {[0, 1, 2, 3, 4].map((tick) => (
          <span
            key={tick}
            className={"absolute top-1/2 whitespace-nowrap" + (tick % 4 ? " @max-[560px]:hidden" : "")}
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
  )
}

/** The whole trace in one strip, so a zoomed view still shows where the selected step sits. */
function Overview({ rows, current, scale, wide }: {
  rows: ReadonlyArray<Signal>
  current: Signal
  scale: TimeScale
  wide: boolean
}) {
  return (
    <div className={waterfallColumns(wide) + " h-11 text-xs text-fg-muted"}>
      <span>Whole trace</span>
      <div
        role="img"
        className="relative h-7 rounded-sm border border-hairline bg-field overflow-hidden"
        aria-label="The whole trace, with the selected step marked"
      >
        {rows.map((row, position) => (
          <span
            key={position}
            className={"absolute " + (row === current ? "z-10 bg-fg" : barColor(row))}
            style={{
              top: position / rows.length * 94 + "%",
              height: Math.max(1, 24 / rows.length),
              left: (Number(row.at) - scale.start) / scale.width * 100 + "%",
              width: elapsed(row) / scale.width * 100 + "%",
              minWidth: 1
            }}
          />
        ))}
      </div>
    </div>
  )
}
