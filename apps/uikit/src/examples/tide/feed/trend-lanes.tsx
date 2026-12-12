import { useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/** A trend on the window's time line: where it was first and last seen, from 0 (the window's start) to 1 (now). */
export interface TrendLane {
  readonly key: string
  readonly name: string
  readonly context: string | null
  readonly promoted: boolean
  readonly from: number
  readonly to: number
  /** Read with the lane: "09:10 to 14:40". */
  readonly when: string
  readonly bestPosition: number
  readonly times: number
}

/** A tick on the time axis, at a share of the window. */
export interface LaneTick {
  readonly at: number
  readonly label: string
}

function Span({ lane }: { readonly lane: TrendLane }) {
  const style = useMemo(
    () => ({ insetInlineStart: `${lane.from * 100}%`, width: `max(10px, ${(lane.to - lane.from) * 100}%)` }),
    [lane.from, lane.to]
  )
  return (
    <span
      style={style}
      className={cn("absolute inset-y-1 rounded-full", lane.promoted ? "bg-chart-2" : "bg-chart-1")}
    />
  )
}

function Tick({ tick }: { readonly tick: LaneTick }) {
  const style = useMemo(() => ({ insetInlineStart: `${tick.at * 100}%` }), [tick.at])
  return (
    <span
      style={style}
      className="absolute top-0 -translate-x-1/2 text-[11px] leading-4 text-fg-subtle tabular first:translate-x-0 last:-translate-x-full rtl:translate-x-1/2"
    >
      {tick.label}
    </span>
  )
}

/**
 * The trends an account saw over a window, one lane each on a shared time line (a Gantt strip): from when X first
 * showed it to when it last did, its best place and how often it came up. Promoted trends take the second series
 * colour and say so in words.
 */
export function TrendLanes({
  lanes,
  ticks,
  className
}: {
  readonly lanes: ReadonlyArray<TrendLane>
  readonly ticks: ReadonlyArray<LaneTick>
  readonly className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <ol aria-label="Trends you saw" className="flex flex-col">
        {lanes.map((lane) => (
          <li
            key={lane.key}
            className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.75rem] items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-100 hover:bg-hover max-sm:grid-cols-[minmax(0,1fr)_2.75rem]"
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[14px] leading-5 font-medium text-fg">{lane.name}</span>
              <span className="truncate text-[12px] leading-4 text-fg-muted">
                {lane.promoted ? "Promoted" : lane.context ?? `Seen ${lane.times} times`}
                <span className="sr-only">{`, ${lane.when}`}</span>
              </span>
            </span>
            <span aria-hidden="true" className="relative h-5 max-sm:col-span-2 max-sm:row-start-2">
              <span className="absolute inset-x-0 top-1/2 h-px bg-hairline dark:bg-border" />
              <Span lane={lane} />
            </span>
            <span className="text-end text-[13px] leading-5 font-medium text-fg tabular max-sm:row-start-1 max-sm:col-start-2">
              <span className="sr-only">Best place</span>#{lane.bestPosition}
            </span>
          </li>
        ))}
      </ol>
      <div
        aria-hidden="true"
        className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.75rem] gap-3 px-2 max-sm:grid-cols-[minmax(0,1fr)]"
      >
        <span className="max-sm:hidden" />
        <span className="relative h-4">
          {ticks.map((tick) => <Tick key={tick.label} tick={tick} />)}
        </span>
      </div>
    </div>
  )
}
