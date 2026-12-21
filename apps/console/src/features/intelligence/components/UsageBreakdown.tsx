/**
 * One group's share of a usage total.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useState } from "react"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { spendSummary, usd } from "../model/spend.ts"
import type { Metric } from "./UsageChart.tsx"

/**
 * The totals for one app, role, provider, model or agent.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UsageShare =
  & { readonly id: string; readonly title: string; readonly app?: string }
  & Readonly<Record<Metric | "outstanding", number>>

/** @internal */
export function UsageBreakdown({ rows, group, metric, label }: {
  rows: ReadonlyArray<UsageShare>
  group: string
  metric: Metric
  label: string
}) {
  const [expanded, setExpanded] = useState(false)
  const total = rows.reduce((sum, row) => sum + row[metric], 0)
  if (!rows.length) return null
  return (
    <div className="overflow-hidden rounded-xl border border-hairline">
      <table
        aria-label={label + " by " + group.toLowerCase()}
        className="w-full table-fixed text-left text-xs tabular-nums"
      >
        <thead className="bg-panel/50 text-fg-muted">
          <tr className="[&_th]:font-medium">
            <th className="px-4 py-2">{group}</th>
            <th className="w-16 text-right @min-[520px]:w-2/5">Share</th>
            <th className="w-28 px-4 text-right @min-[520px]:w-40">{label}</th>
          </tr>
        </thead>
        <tbody>
          {(expanded ? rows : rows.slice(0, 8)).map((row) => {
            const value = row[metric]
            const share = total ? value / total * 100 : 0
            return (
              <tr key={row.id} className="border-t border-hairline">
                <th scope="row" className="px-4 py-3 text-[13px] font-medium wrap-anywhere">
                  {row.app ? <AppLink app={row.app} /> : row.title}
                </th>
                <td>
                  <div className="flex items-center justify-end gap-3 text-fg-muted">
                    <div className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-field-2 @min-[520px]:block">
                      <div className="h-full rounded-full bg-accent" style={{ width: share + "%" }} />
                    </div>
                    <span className="w-14 text-right">
                      {total ? share > 0 && share < 0.1 ? "<0.1%" : Number(share.toFixed(1)) + "%" : "—"}
                    </span>
                  </div>
                </td>
                <td className="px-4 text-right wrap-anywhere" title={metric === "cost" ? usd(value) : undefined}>
                  {metric === "cost" ? spendSummary(value) : value.toLocaleString()}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {rows.length > 8 && (
        <Button size="sm" variant="ghost" className="m-2" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : "Show all " + rows.length}
        </Button>
      )}
    </div>
  )
}
