/**
 * One step of a trace: its name in the tree, its bar on the shared time scale and how long it took.
 * @stability unstable
 * @since 0.0.1
 */
import { appName } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import type { KeyboardEvent } from "react"

import { display } from "../../../lib/displayValue.ts"
import { outcome } from "../model/outcome.ts"
import type { Signal } from "../model/signal.ts"
import { elapsed, readsDatabase } from "../model/traceTiming.ts"

/**
 * The colour of a step's bar: failed first, then database, then everything else.
 * @internal
 */
export function barColor(row: Signal) {
  if (outcome(row.outcome) === "failed") return "bg-danger"
  return readsDatabase(row) ? "bg-teal-500" : "bg-accent-solid"
}

/**
 * The grid every line of the waterfall shares, so names, bars and durations stay in their columns.
 * @internal
 */
export function waterfallColumns(wide: boolean) {
  return "grid gap-3 items-center px-4 @max-[560px]:gap-2 @max-[560px]:pr-3 @max-[560px]:grid-cols-[minmax(0,1fr)_28%_56px] " +
    (wide
      ? "@min-[560px]:grid-cols-[minmax(270px,50%)_1fr_68px]"
      : "@min-[560px]:grid-cols-[minmax(172px,36%)_1fr_68px]")
}

/**
 * The trace's time scale: when it starts and how many milliseconds its full width covers.
 * @internal
 */
export interface TimeScale {
  readonly start: number
  readonly width: number
}

/**
 * The step and its fold button. `branch` draws the guide lines from the steps above. `mark` is the moment the request
 * was answered, for a trace whose work went on after it.
 * @internal
 */
export function WaterfallRow({ row, index, branch, scale, wide, app, selected, fold, mark, onSelect, onKeyDown }: {
  row: Signal
  index: number
  branch: ReadonlyArray<boolean>
  scale: TimeScale
  wide: boolean
  /** The step ran in another app than the trace began in, so the row names it. */
  app: string | undefined
  selected: Signal
  fold: { readonly closed: boolean; readonly toggle: () => void } | undefined
  mark: number | undefined
  onSelect: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const format = useFormat()
  const current = row === selected
  const failed = outcome(row.outcome) === "failed"
  // Six levels fit at full width. Deeper trees shrink the step so every level keeps its guide line.
  const step = branch.length > 6 ? 78 / branch.length : 13
  const place = (of: Signal) => ({
    left: (Number(of.at) - scale.start) / scale.width * 100 + "%",
    width: elapsed(of) / scale.width * 100 + "%"
  })

  return (
    <div className="relative">
      {branch.map((continues, depth) => {
        const last = depth === branch.length - 1

        return (
          <span
            key={depth}
            aria-hidden
            className={"absolute pointer-events-none border-icon/30 " +
              (last ? "top-0 h-1/2 w-3 border-l border-b" : continues ? "inset-y-0 border-l" : "")}
            style={{ left: 20 + depth * step }}
          >
            {continues && last && <span className="absolute top-full h-full -left-px border-l border-icon/30" />}
          </span>
        )
      })}
      {fold && (
        <button
          type="button"
          aria-label={(fold.closed ? "Expand " : "Collapse ") + row.operation}
          aria-expanded={!fold.closed}
          className="absolute z-[1] top-1/2 -translate-y-1/2 grid size-5 place-items-center rounded-md bg-bg text-icon hover:bg-hover hover:text-fg focus-ring"
          style={{ left: 10 + branch.length * step }}
          onClick={fold.toggle}
        >
          <ChevronRightIcon
            size={14}
            className={"motion-safe:transition-[rotate] duration-150 " + (fold.closed ? "" : "rotate-90")}
          />
        </button>
      )}
      <button
        type="button"
        aria-pressed={current}
        data-span-index={index}
        tabIndex={current ? 0 : -1}
        aria-keyshortcuts="ArrowUp ArrowDown Home End ArrowLeft ArrowRight"
        onKeyDown={onKeyDown}
        onClick={onSelect}
        className={waterfallColumns(wide) +
          " w-full focus-ring focus-visible:-outline-offset-1 text-left h-8 hover:bg-hover motion-safe:transition-colors active:bg-pressed aria-pressed:bg-selected"}
      >
        <span
          className="truncate text-[13px]"
          style={{ paddingLeft: branch.length * step + 18 }}
          title={app ? row.operation + ", " + appName(app) : row.operation}
        >
          <span className={failed ? "text-danger-fg" : undefined}>{row.operation}</span>
          {failed && <span className="sr-only">, failed</span>}
          {app && <span className="ml-1.5 text-xs text-fg-muted">{appName(app)}</span>}
        </span>
        <span className="relative h-full bg-[linear-gradient(to_right,var(--color-hairline)_1px,transparent_1px)] bg-size-[25%_100%]">
          <span aria-hidden className="absolute inset-y-0 bg-hover" style={place(selected)} />
          {mark !== undefined && (
            <i
              title="Request answered"
              className="absolute inset-y-0 border-l border-dashed border-icon"
              style={{ left: mark / scale.width * 100 + "%" }}
            />
          )}
          <span
            title={"Starts after " + display("durationMs", Number(row.at) - scale.start, format) + ", takes " +
              display("durationMs", row.durationMs, format)}
            className={"absolute top-1/2 h-2.5 min-w-0.5 -translate-y-1/2 rounded-[2px] " + barColor(row)}
            style={place(row)}
          />
        </span>
        <span className="text-right text-xs text-fg-muted">{display("durationMs", row.durationMs, format)}</span>
      </button>
    </div>
  )
}
