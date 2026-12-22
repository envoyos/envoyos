/**
 * Pair a proportion with the counts that explain it.
 * @stability unstable
 * @since 0.0.1
 */
import { RadialGauge } from "@envoyos/ui/donut-chart"
import { useFormat } from "@envoyos/ui/format-provider"
import type { ReactNode } from "react"

/**
 * A titled panel with an optional gauge for a rate and the readings that explain it.
 * @internal
 */
export function ReadingPanel({ heading, icon, rate, children, action }: {
  heading: string
  icon: ReactNode
  rate?: number | null
  children: ReactNode
  action?: ReactNode
}) {
  const format = useFormat()
  return (
    <section className="@container flex min-w-0 flex-col rounded-xl border border-hairline">
      <header className="flex min-h-11 items-center justify-between gap-2 border-b border-hairline px-4 py-2">
        <h2 className="flex items-center gap-2 font-medium">{icon}{heading}</h2>
        {action}
      </header>
      <div className="flex grow flex-col items-center justify-center gap-x-7 px-4 py-3 @min-[435px]:flex-row @min-[500px]:px-6">
        {rate !== undefined && (
          <RadialGauge
            size={144}
            thickness={11}
            label={heading}
            value={(rate ?? 0) * 100}
            format={(value) => rate === null ? "—" : format.percent(value / 100)}
          />
        )}
        <dl className="w-full min-w-0 flex-1 divide-y divide-hairline tabular-nums">{children}</dl>
      </div>
    </section>
  )
}

/**
 * One labelled reading, with its share of the total when one applies.
 * @internal
 */
export function Reading({ label, value, share }: { label: string; value: ReactNode; share?: number | undefined }) {
  const format = useFormat()
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="flex min-w-0 items-baseline gap-3 wrap-anywhere text-right font-medium">
        {value}
        {share !== undefined && <span className="w-12 text-xs text-fg-muted">{format.percent(share)}</span>}
      </dd>
    </div>
  )
}
