/**
 * One group's share of a usage total.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"
import { useState } from "react"

import { AppLink } from "../../../components/RecordLinks.tsx"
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

/**
 * Ranks each group's share of the selected metric as a bar list.
 * @internal
 */
export function UsageBreakdown({ rows, group, metric, label }: {
  rows: ReadonlyArray<UsageShare>
  group: string
  metric: Metric
  label: string
}) {
  const format = useFormat()
  const [expanded, setExpanded] = useState(false)

  const total = rows.reduce((sum, row) => sum + row[metric], 0)
  if (!rows.length) return null
  return (
    <div>
      <Table aria-label={label + " by " + group.toLowerCase()} className="table-fixed text-left text-xs tabular-nums">
        <TableHeader>
          <TableRow>
            <TableHead>{group}</TableHead>
            <TableHead numeric className="w-16 px-0 @min-[520px]:w-2/5">Share</TableHead>
            <TableHead numeric className="w-28 @min-[520px]:w-40">{label}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(expanded ? rows : rows.slice(0, 8)).map((row) => {
            const value = row[metric]
            const share = total ? value / total : 0

            return (
              <TableRow key={row.id}>
                <th
                  scope="row"
                  className="h-10 border-b border-divider px-4 text-[13px] font-medium wrap-anywhere"
                >
                  {row.app ? <AppLink app={row.app} /> : row.title}
                </th>
                <TableCell className="px-0">
                  <div className="flex items-center justify-end gap-3 text-fg-muted">
                    <div className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-field-2 @min-[520px]:block">
                      <div className="h-full rounded-full bg-accent" style={{ width: share * 100 + "%" }} />
                    </div>
                    <span className="w-14 text-right">
                      {total
                        ? share > 0 && share < 0.001 ? "Under " + format.percent(0.001) : format.percent(share)
                        : "—"}
                    </span>
                  </div>
                </TableCell>
                <TableCell
                  numeric
                  className="whitespace-normal wrap-anywhere"
                  title={metric === "cost" ? format.money(value, { exact: true }) : undefined}
                >
                  {metric === "cost" ? format.money(value) : format.number(value)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {rows.length > 8 && (
        <Button size="sm" variant="ghost" className="m-2" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : "Show all " + rows.length}
        </Button>
      )}
    </div>
  )
}
