import { useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/**
 * A group against the median: `lift` is the group's median over the account's (1 the same, 2 twice as much), `null`
 * when the group has too few posts to say.
 */
export interface LiftRow {
  readonly key: string
  readonly label: string
  readonly lift: number | null
  /** Under the label, quiet: "12 posts". */
  readonly detail?: string
}

// Bars run on a log scale, so twice as much and half as much are the same length either side; ¼× to 4× fill the side.
const REACH = 2
const PERCENT = new Intl.NumberFormat("en", { maximumFractionDigits: 0, signDisplay: "exceptZero" })

const sideOf = (lift: number) => (lift <= 0 ? 1 : Math.min(1, Math.abs(Math.log2(lift)) / REACH))

/** "+42%", "−18%", or "Median" for a lift that rounds to none. */
export const liftWords = (lift: number): string => {
  const percent = Math.round((lift - 1) * 100)
  return percent === 0 ? "Median" : `${PERCENT.format(percent).replace("-", "−")}%`
}

function Bar({ lift }: { readonly lift: number }) {
  const above = lift >= 1
  const style = useMemo(() => ({ width: `${Math.max(sideOf(lift) * 50, lift === 1 ? 0 : 1.5)}%` }), [lift])
  return (
    <span
      style={style}
      className={cn(
        "absolute inset-y-0 transition-[width] duration-500 ease-snappy motion-reduce:transition-none",
        // Square at the median line, 4px round at the data end.
        above ? "start-1/2 rounded-e-[4px] bg-chart-1" : "end-1/2 rounded-s-[4px] bg-fg-faint"
      )}
    />
  )
}

/**
 * Groups against the median, one row each: the name, a bar either side of a median line (the accent above, grey
 * below), and how far off it is in words ("+42%"). Bars are on a log scale, so double and half read the same length.
 * A group with too few posts is greyed, with no bar, and says so. Every number is text, so nothing rests on colour or
 * on hovering.
 */
export function LiftBars({
  rows,
  label,
  className
}: {
  readonly rows: ReadonlyArray<LiftRow>
  /** Names the list for screen readers: "Impressions by format against your median". */
  readonly label: string
  readonly className?: string
}) {
  return (
    <ul aria-label={label} className={cn("flex flex-col", className)}>
      {rows.map((row) => (
        <li
          key={row.key}
          data-too-few={row.lift === null ? "" : undefined}
          className="grid grid-cols-[minmax(84px,7.5rem)_minmax(0,1fr)_4.5rem] items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-100 hover:bg-hover"
        >
          <span className="flex min-w-0 flex-col">
            <span className={cn("truncate text-[14px] leading-5", row.lift === null ? "text-fg-muted" : "text-fg")}>
              {row.label}
            </span>
            {row.detail === undefined ?
              null :
              <span className="truncate text-[12px] leading-4 text-fg-muted">{row.detail}</span>}
          </span>
          <span aria-hidden="true" className="relative h-3.5">
            <span className="absolute inset-y-[-4px] start-1/2 w-px -translate-x-1/2 bg-fg-faint" />
            {row.lift === null ? null : <Bar lift={row.lift} />}
          </span>
          <span
            className={cn(
              "text-end text-[13px] leading-5 tabular",
              row.lift === null ? "text-fg-subtle" : row.lift >= 1 ? "font-medium text-fg" : "font-medium text-fg-muted"
            )}
          >
            {row.lift === null ? "Too few" : liftWords(row.lift)}
          </span>
        </li>
      ))}
    </ul>
  )
}
