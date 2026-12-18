import { Button } from "@envoyos/ui/button"
import { StatusDistribution } from "@envoyos/ui/status-distribution"
import { useEffect, useState } from "react"
import { statusKind, StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Conditions } from "../../../lib/collection.ts"
import { elapsedSeconds } from "../../../lib/elapsed.ts"
import { type Entry, keyOf, state, title } from "../../../lib/records.ts"

function QueueAge() {
  const { rows, href } = useScreen()
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000)

    return () => window.clearInterval(timer)
  }, [])

  const waiting = rows.filter((row) =>
    (row.status === "queued" || row.status === "waiting_capacity" || row.status === "retrying") &&
    typeof row.created === "number" && (typeof row.due !== "number" || row.due <= now)
  )
  const oldest = waiting.toSorted((left, right) => Number(left.created) - Number(right.created))[0]

  if (!oldest) return null

  return (
    <a
      className="focus-ring ml-auto flex min-w-0 items-center gap-2 rounded text-xs text-fg-muted hover:text-fg"
      href={href("runs", keyOf(oldest))}
      title={title(oldest)}
    >
      Oldest pending
      <span className="font-medium tabular-nums text-fg">
        {elapsedSeconds(Math.max(0, now - Number(oldest.created)) / 1000)}
      </span>
    </a>
  )
}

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
  if (queue) {
    return (
      <div className="flex flex-wrap items-center gap-2 px-3 pt-4 pb-1 @min-[720px]:px-[22px]">
        {Array.from(counts, ([name, count]) => (
          <Button
            key={name}
            size="sm"
            variant="secondary"
            className="aria-pressed:ring-1 aria-pressed:ring-accent-solid aria-pressed:bg-accent-solid/10"
            aria-pressed={selected.includes(name)}
            onClick={() => toggle(name)}
          >
            <StatusValue name={name} />
            <span className="tabular-nums">{count}</span>
          </Button>
        ))}
        <QueueAge />
      </div>
    )
  }
  return (
    <div className="px-3 pt-4 pb-2 @min-[720px]:px-[22px]">
      <StatusDistribution
        label="Runs by status"
        items={Array.from(counts, ([name, count]) => ({ name, count, kind: statusKind(name) }))}
        selected={selected}
        toggle={toggle}
      />
    </div>
  )
}
