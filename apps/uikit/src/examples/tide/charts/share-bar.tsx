import { useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

/** The chart series a part is drawn in, in fixed order: the same part keeps its colour whatever else is shown. */
export type SeriesSlot = 1 | 2 | 3

export interface SharePart {
  readonly key: string
  readonly label: string
  readonly value: number
  readonly slot: SeriesSlot
}

const FILL: Readonly<Record<SeriesSlot, string>> = { 1: "bg-chart-1", 2: "bg-chart-2", 3: "bg-chart-3" }
// A share printed inside its block: white or near-black by the fill's lightness, so it keeps 4.5:1 in either theme.
const LABEL: Readonly<Record<SeriesSlot, string>> = {
  1: "text-white dark:text-[#0b0b0b]",
  2: "text-[#0b0b0b]",
  3: "text-[#0b0b0b]"
}
const COUNT = new Intl.NumberFormat("en")

/** A part's share of the whole, rounded to a whole percent. */
export const shareOf = (value: number, total: number): number => (total === 0 ? 0 : Math.round((value / total) * 100))

function Block({ part, total }: { readonly part: SharePart; readonly total: number }) {
  const share = shareOf(part.value, total)
  const style = useMemo(() => ({ flexGrow: part.value }), [part.value])
  return (
    <span
      style={style}
      className={cn(
        "flex min-w-1 basis-0 items-center overflow-hidden rounded-[4px] ps-2 transition-[flex-grow] duration-500 ease-snappy motion-reduce:transition-none",
        FILL[part.slot]
      )}
    >
      {/* Only a block wide enough for its label prints it; the legend has every number. */}
      {share < 9
        ? null
        : <span className={cn("text-[12px] leading-none font-semibold tabular", LABEL[part.slot])}>{share}%</span>}
    </span>
  )
}

/**
 * One whole split into its parts (dataviz's tall segmented bar): a 28px bar of blocks with 2px between them, each
 * printing its share when it fits, and a legend naming every part with its count and share. The bar's accessible
 * name reads every part, so nothing rests on colour.
 */
export function ShareBar({
  parts,
  label,
  className
}: {
  readonly parts: ReadonlyArray<SharePart>
  /** What the whole is: "Posts in your For You". */
  readonly label: string
  readonly className?: string
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const shown = parts.filter((part) => part.value > 0)
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div
        // The bar is drawn from spans, so it takes the img role and says the parts as its name.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="img"
        aria-label={`${label}: ${parts.map((part) => `${part.label} ${shareOf(part.value, total)}%`).join(", ")}`}
        className="flex h-7 gap-0.5"
      >
        {shown.length === 0 ?
          <span className="flex-1 rounded-[4px] bg-bg-3" /> :
          shown.map((part) => <Block key={part.key} part={part} total={total} />)}
      </div>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] leading-[18px]">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <i className={cn("size-2.5 rounded-[3px]", FILL[part.slot])} />
            <span className="text-fg">{part.label}</span>
            <span className="text-fg-muted tabular">
              {COUNT.format(part.value)} ({shareOf(part.value, total)}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
