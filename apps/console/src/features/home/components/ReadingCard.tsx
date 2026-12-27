/**
 * One reading on the overview: its newest value and how it moved.
 * @stability unstable
 * @since 0.0.1
 */
import type { Trends } from "@envoyos/protocol/Telemetry"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { Trend } from "../../../components/Trend.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Card, pointsOf } from "../model/cards.ts"

const surface =
  "group/reading panel-surface flex min-w-0 flex-col gap-1 rounded-xl bg-panel p-4 shadow-card [--surface:var(--color-panel)]"

/**
 * The card's shape while its first reading loads.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReadingSkeleton({ label }: { label: string }) {
  return (
    <div className={surface}>
      <span className="text-[13px] leading-5 font-medium">{label}</span>
      <span className="flex h-7 items-center">
        <SkeletonBox width={88} height={18} />
      </span>
      <span className="mt-3 flex h-12 items-end">
        <SkeletonBox width="100%" height={28} />
      </span>
    </div>
  )
}

/**
 * Links to the page with the detail. `trends` is `undefined` when the server could not answer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReadingCard({ card, trends }: { card: Card; trends: typeof Trends.Type | undefined }) {
  const format = useFormat()
  const { href } = useScreen()
  const latest = trends?.latest[card.name]
  const points = trends ? pointsOf(trends, card.name) : []
  const note = trends && latest !== undefined ? card.note?.(trends, format) : undefined

  return (
    <a
      href={href(card.page)}
      className={surface + " text-xs text-fg-muted outline-none transition-colors hover:bg-hover focus-ring"}
    >
      <span className="flex items-center justify-between gap-2 text-[13px] leading-5 font-medium text-fg">
        {card.label}
        <ChevronRightIcon
          size={14}
          className="text-icon opacity-0 transition-opacity group-hover/reading:opacity-100 group-focus-visible/reading:opacity-100"
        />
      </span>
      <span className="flex h-7 min-w-0 items-baseline gap-1.5">
        <span className="text-[21px] leading-7 font-[520] tracking-tight text-ink tabular-nums">
          {latest === undefined ? "—" : card.describe(latest, format)}
        </span>
        <span className={"truncate" + (latest === undefined ? "" : " @max-[560px]:hidden")}>
          {latest === undefined ? trends ? "No readings yet" : "Couldn’t load" : card.unit}
        </span>
        {note && <span className="ml-auto shrink-0 tabular-nums @max-[560px]:hidden">{note}</span>}
      </span>
      <span className="mt-3 block h-12">
        {points.length > 1 ?
          (
            <Trend
              label={card.label}
              values={points.map(({ value }) => value)}
              tone={card.tone}
              describe={(value) => card.describe(value, format)}
              when={(index) => format.time(points[index].at)}
            />
          ) :
          <span aria-hidden="true" className="block h-full border-b border-dashed border-border-strong" />}
      </span>
    </a>
  )
}
