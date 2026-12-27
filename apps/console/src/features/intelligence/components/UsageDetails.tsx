/**
 * The usage numbers few owners need: speed, failures, charges still open and every count in one table.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useFormat } from "@envoyos/ui/format-provider"
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { rangeStart, type UsageRange, usageSummaryAtom, utcDayAtom } from "../atoms/usage.ts"
import { type CostLine, type Dimension, groupUsage } from "../model/usage.ts"
import { usageList } from "../model/usageListings.tsx"

function Stats({ items }: { items: ReadonlyArray<readonly [label: string, value: string]> }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 @min-[560px]:grid-cols-5">
      {items.map(([label, value]) => (
        <div key={label} className="grid gap-0.5">
          <dt className="text-xs text-fg-muted">{label}</dt>
          <dd className="font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The request summary of the range, and a table of every count for each value of `dimension`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageDetails({ rows, days, dimension, nameOf }: {
  rows: ReadonlyArray<CostLine>
  days: UsageRange
  dimension: Dimension
  nameOf: (dimension: Dimension, id: string) => string
}) {
  const format = useFormat()
  const today = useAtomValue(utcDayAtom)

  const spent = rows.reduce((sum, row) => sum + row.cost, 0)
  const requests = rows.reduce((sum, row) => sum + row.requests, 0)
  const held = rows.reduce((sum, row) => sum + row.outstanding, 0)

  return (
    <div className="grid min-w-0 gap-4">
      <QueryState
        atom={usageSummaryAtom(rangeStart(days, today))}
        name="request summary"
        pending={<SkeletonBox height={40} />}
      >
        {(summary) => (
          <Stats
            items={[
              ["Cost per request", requests ? format.money(spent / requests, { exact: true }) : "None yet"],
              ["Held for open charges", format.money(held, { exact: true })],
              ["All requests", format.number(summary.requests)],
              ["Failed", summary.failureRate === null ? "None yet" : format.percent(summary.failureRate)],
              ["Slowest 5% take", summary.p95 === null ? "None yet" : format.duration(summary.p95) + " or more"]
            ]}
          />
        )}
      </QueryState>
      <div className="-mx-3 @min-[720px]:-mx-[22px]">
        <Collection
          key={dimension}
          listing={usageList}
          rows={groupUsage(rows, dimension, "cost").map((share) => ({
            ...share,
            name: nameOf(dimension, share.id),
            ...dimension === "app" && share.id && { app: share.id }
          }))}
        />
      </div>
    </div>
  )
}
