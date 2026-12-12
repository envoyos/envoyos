import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from "lucide-react"

import { Sparkline } from "@envoyos/ui/chart"
import { cn } from "@envoyos/ui/lib/cn"
import { Figure } from "../figure.tsx"

const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" })

const DIRECTION = {
  up: { Icon: ArrowUpRightIcon, tone: "text-valid-fg" },
  down: { Icon: ArrowDownRightIcon, tone: "text-danger-fg" },
  flat: { Icon: MinusIcon, tone: "text-fg-muted" }
} as const

/** A change as a percentage, never told by colour alone: an arrow, a sign and the tone. */
function PercentChange({ change }: { readonly change: number }) {
  const { Icon, tone } = DIRECTION[change > 0 ? "up" : change < 0 ? "down" : "flat"]
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-[13px] leading-[18px] font-medium tabular", tone)}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
      {PERCENT.format(change)}
    </span>
  )
}

export interface StatTileProps {
  /** What it counts: "Impressions". */
  readonly label: string
  readonly value: number
  /** The change against the range before, as a fraction (0.12 is +12%); `null` when there is nothing to compare. */
  readonly change: number | null
  /** The range's values, oldest first, drawn as the sparkline; fewer than two draw none. */
  readonly points: ReadonlyArray<number>
  /** What the change compares against, for screen readers and the tooltip: "the 30 days before". */
  readonly against: string
  readonly className?: string
}

/**
 * One figure of a range, Typefully's way: its name, the value large (its digits roll), its change against the range
 * before, and a sparkline of the range under it. Flat: a raised surface, no border.
 */
export function StatTile({ label, value, change, points, against, className }: StatTileProps) {
  return (
    <section
      aria-label={label}
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-2xl border border-divider bg-bg-2 px-3 sm:px-4 pt-3.5 pb-2",
        className
      )}
    >
      <h3 className="truncate text-[14px] leading-5 font-medium text-fg">{label}</h3>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span className="text-[26px] leading-8 font-bold tracking-[-0.03em] text-fg">
          <Figure value={value} />
        </span>
        {change === null ?
          null :
          (
            <span title={`Against ${against}`}>
              <PercentChange change={change} />
              <span className="sr-only">against {against}</span>
            </span>
          )}
      </div>
      <div className="h-10">
        {points.length < 2 ? null : <Sparkline values={points} height={40} label={`${label} by day`} />}
      </div>
    </section>
  )
}
