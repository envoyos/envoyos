import { type KeyboardEvent, useCallback, useMemo, useRef, useState } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/** An hour of the week: 0 (Sunday) to 6, 0 to 23. */
export interface WeekHour {
  readonly weekday: number
  readonly hour: number
}

export interface WeekSlot extends WeekHour {
  readonly activity: number
}

// Monday first, as people plan a week.
const ROWS = [1, 2, 3, 4, 5, 6, 0] as const
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const
const LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const
/** Five steps of one hue, light to strong: few steps read apart, more blur (dataviz: ≤ 7 classes). */
const STEPS = [10, 28, 48, 70, 100] as const

const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`

const stepOf = (activity: number, peak: number) =>
  peak <= 0 ? -1 : Math.min(STEPS.length - 1, Math.floor((activity / peak) * STEPS.length - 1e-9))

const fillOf = (step: number) =>
  step < 0 ? "var(--color-bg-3)" : `color-mix(in srgb, var(--color-chart-1) ${STEPS[step]}%, var(--color-bg-3))`

const key = ({ weekday, hour }: WeekHour) => weekday * 24 + hour

// The legend's swatches, as classes so they need no style objects: the same mixes as the cells.
const LEGEND = [
  "bg-[color-mix(in_srgb,var(--color-chart-1)_10%,var(--color-bg-3))]",
  "bg-[color-mix(in_srgb,var(--color-chart-1)_28%,var(--color-bg-3))]",
  "bg-[color-mix(in_srgb,var(--color-chart-1)_48%,var(--color-bg-3))]",
  "bg-[color-mix(in_srgb,var(--color-chart-1)_70%,var(--color-bg-3))]",
  "bg-chart-1"
] as const

interface CellProps {
  readonly weekday: number
  readonly hour: number
  readonly value: number
  readonly peak: number
  readonly rank: number | undefined
  readonly active: boolean
  readonly reading: boolean
  readonly onRead: (weekday: number, hour: number) => void
  readonly onKey: (event: KeyboardEvent<HTMLTableCellElement>) => void
}

function HeatCell({ weekday, hour, value, peak, rank, active, reading, onRead, onKey }: CellProps) {
  const read = useCallback(() => onRead(weekday, hour), [hour, onRead, weekday])
  const style = useMemo(() => ({ background: fillOf(stepOf(value, peak)) }), [peak, value])
  const share = peak <= 0 ? 0 : Math.round((value / peak) * 100)
  return (
    <td
      data-cell={weekday * 24 + hour}
      tabIndex={active ? 0 : -1}
      aria-label={`${LONG[weekday]} ${hourLabel(hour)}, ${share}% of the busiest hour${
        rank === undefined ? "" : `, best time ${rank}`
      }`}
      onPointerEnter={read}
      onFocus={read}
      onKeyDown={onKey}
      style={style}
      className={cn(
        "relative aspect-square min-w-0 rounded-[3px] p-0 text-center align-middle outline-none",
        "transition-[box-shadow] duration-100 focus-visible:shadow-focus",
        active && reading && "shadow-[0_0_0_1.5px_var(--color-ink)]"
      )}
    >
      {rank === undefined ?
        null :
        (
          <span aria-hidden="true" className="text-[9px] leading-none font-bold text-white max-sm:text-[8px]">
            {rank}
          </span>
        )}
    </td>
  )
}

const NO_BEST: ReadonlyArray<WeekHour> = []

/**
 * When an audience is on X, hour by hour across the week: one hue from faint to strong in five steps, the best hours
 * to post numbered. Hover a cell, or tab into the grid and use the arrow keys, and the line under it reads the hour
 * out; the grid is one tab stop.
 */
export function WeekHeatmap({
  slots,
  best = NO_BEST,
  label,
  className
}: {
  readonly slots: ReadonlyArray<WeekSlot>
  readonly best?: ReadonlyArray<WeekHour>
  /** Names the grid for screen readers: "Audience activity by hour". */
  readonly label: string
  readonly className?: string
}) {
  const byKey = useMemo(() => new Map(slots.map((slot) => [key(slot), slot.activity])), [slots])
  const peak = useMemo(() => Math.max(0, ...slots.map((slot) => slot.activity)), [slots])
  const ranks = useMemo(() => new Map(best.map((slot, index) => [key(slot), index + 1])), [best])
  const [active, setActive] = useState<WeekHour>(() => best[0] ?? { weekday: 1, hour: 9 })
  const [reading, setReading] = useState(false)
  const table = useRef<HTMLTableElement>(null)

  const read = useCallback((weekday: number, hour: number) => {
    setActive({ weekday, hour })
    setReading(true)
  }, [])
  const leave = useCallback(() => setReading(false), [])
  const move = useCallback((event: KeyboardEvent<HTMLTableCellElement>) => {
    const row = ROWS.indexOf(active.weekday as (typeof ROWS)[number])
    const next = {
      ArrowLeft: { weekday: active.weekday, hour: Math.max(0, active.hour - 1) },
      ArrowRight: { weekday: active.weekday, hour: Math.min(23, active.hour + 1) },
      ArrowUp: { weekday: ROWS[Math.max(0, row - 1)]!, hour: active.hour },
      ArrowDown: { weekday: ROWS[Math.min(ROWS.length - 1, row + 1)]!, hour: active.hour },
      Home: { weekday: active.weekday, hour: 0 },
      End: { weekday: active.weekday, hour: 23 }
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    table.current?.querySelector<HTMLElement>(`[data-cell="${key(next)}"]`)?.focus()
  }, [active])

  const activity = byKey.get(key(active)) ?? 0
  const rank = ranks.get(key(active))
  const share = peak <= 0 ? 0 : Math.round((activity / peak) * 100)

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <table
        ref={table}
        aria-label={label}
        onPointerLeave={leave}
        className="w-full table-fixed border-separate border-spacing-0.5"
      >
        <thead aria-hidden="true">
          <tr>
            <th className="w-8">
              <span className="sr-only">Day</span>
            </th>
            {HOURS.map((hour) => (
              <th key={hour} className="p-0 text-start text-[11px] leading-4 font-normal text-fg-subtle tabular">
                {hour % 6 === 0 ? String(hour).padStart(2, "0") : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((weekday) => (
            <tr key={weekday}>
              <th scope="row" className="p-0 pe-1 text-start text-[11px] leading-4 font-normal text-fg-subtle">
                {SHORT[weekday]}
              </th>
              {HOURS.map((hour) => (
                <HeatCell
                  key={hour}
                  weekday={weekday}
                  hour={hour}
                  value={byKey.get(weekday * 24 + hour) ?? 0}
                  peak={peak}
                  rank={ranks.get(weekday * 24 + hour)}
                  active={active.weekday === weekday && active.hour === hour}
                  reading={reading}
                  onRead={read}
                  onKey={move}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] leading-[18px]">
        <output aria-live="polite" className="min-h-[18px] text-fg-muted">
          <span className="font-medium text-fg">{LONG[active.weekday]} {hourLabel(active.hour)}</span>
          {`, ${share}% of the busiest hour`}
          {rank === undefined ? null : <span className="font-medium text-fg">{`, best time ${rank}`}</span>}
        </output>
        <span aria-hidden="true" className="flex items-center gap-1.5 text-[12px] text-fg-subtle">
          Less
          {STEPS.map((step, index) => <i key={step} className={cn("size-2.5 rounded-[2px]", LEGEND[index])} />)}
          More
        </span>
      </div>
    </div>
  )
}
