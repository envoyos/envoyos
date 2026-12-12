import { useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"
import type { SeriesSlot } from "./share-bar.tsx"

/** One column: what it is ("Tue 8 Dec"), its short tick ("8 Dec"), and its value in each series. */
export interface StackedColumn {
  readonly key: string
  readonly label: string
  readonly tick: string
  readonly parts: Readonly<Partial<Record<SeriesSlot, number>>>
}

export interface StackedSeries {
  readonly slot: SeriesSlot
  readonly label: string
}

const FILL: Readonly<Record<SeriesSlot, string>> = { 1: "bg-chart-1", 2: "bg-chart-2", 3: "bg-chart-3" }

function Segment({ slot, value }: { readonly slot: SeriesSlot; readonly value: number }) {
  const style = useMemo(() => ({ flexGrow: value }), [value])
  return (
    <span
      style={style}
      className={cn("min-h-px basis-0 first:rounded-b-[2px] last:rounded-t-[2px]", FILL[slot])}
    />
  )
}

const totalOf = (column: StackedColumn) => Object.values(column.parts).reduce((sum, value) => sum + (value ?? 0), 0)

function Column({ column, series, max, format }: {
  readonly column: StackedColumn
  readonly series: ReadonlyArray<StackedSeries>
  readonly max: number
  readonly format: (value: number) => string
}) {
  const total = totalOf(column)
  const style = useMemo(() => ({ height: `${max === 0 ? 0 : (total / max) * 100}%` }), [max, total])
  return (
    <li className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${column.label}: ${format(total)}`}>
      <span className="sr-only">{column.label}: {format(total)}</span>
      {total === 0 ?
        <span aria-hidden="true" className="h-0.5 rounded-full bg-bg-3" /> :
        (
          <span aria-hidden="true" style={style} className="flex min-h-1 flex-col-reverse gap-px">
            {series.map(({ slot }) => {
              const value = column.parts[slot] ?? 0
              return value === 0 ? null : <Segment key={slot} slot={slot} value={value} />
            })}
          </span>
        )}
    </li>
  )
}

/**
 * Columns over time, each split into up to three series stacked in their chart colours (spend by day, by tier): a
 * legend above, a 120px plot, and the first, middle and last ticks under it. Each column says its total to screen
 * readers and on hover; the series are named in the legend, so nothing rests on colour alone.
 */
export function StackedColumns({ columns, series, label, format, className }: {
  readonly columns: ReadonlyArray<StackedColumn>
  readonly series: ReadonlyArray<StackedSeries>
  /** What the columns are: "Spend by day, the last 30 days". */
  readonly label: string
  readonly format: (value: number) => string
  readonly className?: string
}) {
  const max = Math.max(0, ...columns.map(totalOf))
  const ticks = columns.length === 0 ? [] : [...new Set([0, Math.floor((columns.length - 1) / 2), columns.length - 1])]
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] leading-[18px]">
        {series.map((each) => (
          <li key={each.slot} className="flex items-center gap-1.5">
            <i className={cn("size-2.5 rounded-[3px]", FILL[each.slot])} />
            <span className="text-fg">{each.label}</span>
          </li>
        ))}
      </ul>
      <ol aria-label={label} className="flex h-[120px] items-end gap-[3px]">
        {columns.map((column) => <Column key={column.key} column={column} series={series} max={max} format={format} />)}
      </ol>
      <div aria-hidden="true" className="flex justify-between text-[12px] leading-4 text-fg-muted tabular">
        {ticks.map((index) => <span key={index}>{columns[index]!.tick}</span>)}
      </div>
    </div>
  )
}
