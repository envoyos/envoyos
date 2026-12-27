/**
 * How usage divides over apps, models or another group.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { type ReactNode, useState } from "react"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { dimensionLabels } from "../model/spend.ts"
import { type CostLine, type Dimension, groupUsage, type Metric, metrics } from "../model/usage.ts"
import { ProviderName } from "./ProviderName.tsx"

const shown = 6

/**
 * A card that ranks the values of `dimension`, each with its share as a bar. `control` replaces the title with a menu
 * that changes the dimension.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageBreakdown({ rows, dimension, metric, nameOf, control }: {
  rows: ReadonlyArray<CostLine>
  dimension: Dimension
  metric: Metric
  nameOf: (dimension: Dimension, id: string) => string
  control?: ReactNode
}) {
  const format = useFormat()
  const [expanded, setExpanded] = useState(false)

  const shares = groupUsage(rows, dimension, metric)
  const total = shares.reduce((sum, share) => sum + share[metric], 0)
  const title = metrics[metric] + " by " + dimensionLabels[dimension].toLowerCase()
  const providers = new Map(rows.map((row) => [row.model, row.provider]))

  function name(id: string) {
    if (dimension === "app" && id) return <AppLink app={id} />

    const provider = dimension === "model" ? providers.get(id) : dimension === "provider" ? id : undefined

    const label = nameOf(dimension, id)

    return provider
      ? <ProviderName provider={provider}>{label}</ProviderName>
      : <span className="block truncate" title={label}>{label}</span>
  }

  return (
    <section className="panel-surface min-w-0 rounded-xl bg-panel p-4 shadow-card">
      <header className="mb-3 flex min-h-6 items-center justify-between gap-2">
        <h2 className="text-[13px] font-medium text-ink">{control ? metrics[metric] : title}</h2>
        {control}
      </header>
      <ul aria-label={title} className="grid gap-3 text-[13px]">
        {(expanded ? shares : shares.slice(0, shown)).map((share) => {
          const value = share[metric]
          const part = total ? value / total : 0

          return (
            <li key={share.id} className="grid gap-1.5">
              <div className="flex h-5 min-w-0 items-center justify-between gap-4">
                <span className="flex min-w-0 font-medium">{name(share.id)}</span>
                <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                  <span className="text-xs text-fg-muted">{format.percent(Math.round(part * 100) / 100)}</span>
                  <span title={metric === "cost" ? format.money(value, { exact: true }) : undefined}>
                    {metric === "cost" ? format.money(value) : format.number(value)}
                  </span>
                </span>
              </div>
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-field-2">
                <div className="h-full rounded-full bg-accent" style={{ width: part * 100 + "%" }} />
              </div>
            </li>
          )
        })}
      </ul>
      {shares.length > shown && (
        <Button size="sm" variant="ghost" className="mt-2 -ml-2" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : "Show all " + shares.length}
        </Button>
      )}
    </section>
  )
}
