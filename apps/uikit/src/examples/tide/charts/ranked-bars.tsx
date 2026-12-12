import { type ReactNode, useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

export interface RankedRow {
  readonly key: string
  readonly label: ReactNode
  readonly value: number
  /** Before the label: an avatar. */
  readonly leading?: ReactNode
  /** Under the label, quiet. */
  readonly detail?: ReactNode
}

const COUNT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
const formatCount = (value: number) => COUNT.format(value)

function Track({ value, max }: { readonly value: number; readonly max: number }) {
  const style = useMemo(() => ({ width: `${max === 0 ? 0 : Math.max(2, (value / max) * 100)}%` }), [max, value])
  return (
    <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-bg-3">
      <span
        style={style}
        className="block h-full rounded-full bg-chart-1 transition-[width] duration-500 ease-snappy motion-reduce:transition-none"
      />
    </span>
  )
}

/**
 * A ranked list with a bar under each name, as long as its value against the largest: topics, the accounts X pushed,
 * where an audience is. One colour, since the rows are the same kind of thing; the value is text at the end.
 */
export function RankedBars({
  rows,
  label,
  format = formatCount,
  className
}: {
  readonly rows: ReadonlyArray<RankedRow>
  /** Names the list for screen readers. */
  readonly label: string
  readonly format?: (value: number) => string
  readonly className?: string
}) {
  const max = Math.max(0, ...rows.map((row) => row.value))
  return (
    <ol aria-label={label} className={cn("flex flex-col gap-3", className)}>
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-3">
          {row.leading}
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3 text-[14px] leading-5">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-fg">{row.label}</span>
                {row.detail === undefined ?
                  null :
                  <span className="truncate text-[12px] leading-4 text-fg-muted">{row.detail}</span>}
              </span>
              <span className="shrink-0 font-medium text-fg tabular">{format(row.value)}</span>
            </span>
            <Track value={row.value} max={max} />
          </span>
        </li>
      ))}
    </ol>
  )
}
