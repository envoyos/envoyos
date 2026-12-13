import { StatusDistribution } from "@envoyos/ui/status-distribution"
import { statusKind } from "../../../components/Status.tsx"
import type { Conditions } from "../../../lib/collection.ts"
import { type Entry, state } from "../../../lib/records.ts"

/** @stability unstable */
export default function RunVolume({ rows, queue, conditions, change }: {
  rows: ReadonlyArray<Entry>
  queue: boolean
  conditions: Conditions
  change: (next: Conditions) => void
}) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const status = state(row)
    if (status) counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  const rule = conditions.rules.find((r) => r.field === "status")
  const selected = rule && !rule.exclude ? rule.values : []
  function toggle(name: string) {
    const values = selected.includes(name) ? selected.filter((v) => v !== name) : [...selected, name]
    const rules = conditions.rules.filter((r) => r.field !== "status")
    if (values.length) rules.push({ field: "status", values, exclude: false })
    change({ ...conditions, rules })
  }
  return (
    <div className="px-3 pt-4 pb-2 @min-[720px]:px-[22px]">
      <StatusDistribution
        label={queue ? "Queue by status" : "Runs by status"}
        items={Array.from(counts, ([name, count]) => ({ name, count, kind: statusKind(name) }))}
        selected={selected}
        toggle={toggle}
      />
    </div>
  )
}
