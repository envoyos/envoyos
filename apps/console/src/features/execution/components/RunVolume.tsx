/**
 * Run counts by status above the Runs and Queues lists.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { StatusDistribution } from "@envoyos/ui/status-distribution"

import { statusKind, statusLabel, StatusValue } from "../../../components/Status.tsx"
import { useNow } from "../../../hooks/useNow.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Conditions } from "../../../lib/collection.ts"
import type { Run } from "../model/run.ts"
import { pending } from "../model/runStatus.ts"

function QueueAge({ runs }: { runs: ReadonlyArray<Run> }) {
  const { href } = useScreen()
  const now = useNow()
  const format = useFormat()

  const waiting = runs.filter((run) => pending(run.status) && (run.due === undefined || run.due <= now))
  const oldest = waiting.toSorted((left, right) => left.created - right.created)[0]

  if (!oldest) return null

  return (
    <a
      className="focus-ring ml-auto flex min-w-0 items-center gap-2 rounded text-xs text-fg-muted hover:text-fg"
      href={href("runs", oldest.id)}
      title={oldest.job}
    >
      Oldest pending
      <span className="font-medium tabular-nums text-fg">
        {format.duration(now - oldest.created)}
      </span>
    </a>
  )
}

function Caption({ runs, className = "" }: { runs: ReadonlyArray<Run>; className?: string }) {
  const format = useFormat()
  return <p className={`text-xs text-fg-muted ${className}`}>In the newest {format.number(runs.length)} runs</p>
}

/**
 * Count runs by status. Each count toggles a status filter on the list below. The counts cover the loaded page, so
 * they say so when older runs exist.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunVolume({ runs, queue, more, conditions, change }: {
  runs: ReadonlyArray<Run>
  queue: boolean
  /** Whether older runs exist past this page. */
  more: boolean
  conditions: Conditions
  change: (next: Conditions) => void
}) {
  const counts = new Map<string, number>()
  for (const run of runs) counts.set(run.status, (counts.get(run.status) ?? 0) + 1)

  const rule = conditions.rules.find((item) => item.field === "status")
  const selected = rule && !rule.exclude ? rule.values : []

  function toggle(name: string) {
    const values = selected.includes(name) ? selected.filter((value) => value !== name) : [...selected, name]
    const rules = conditions.rules.filter((item) => item.field !== "status")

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
        {more && <Caption runs={runs} />}
        <QueueAge runs={runs} />
      </div>
    )
  }

  return (
    <div className="px-3 pt-4 pb-2 @min-[720px]:px-[22px]">
      <StatusDistribution
        label="Runs by status"
        level={2}
        items={Array.from(counts, ([name, count]) => ({
          name,
          label: statusLabel(name),
          count,
          kind: statusKind(name)
        }))}
        selected={selected}
        toggle={toggle}
      />
      {more && <Caption runs={runs} className="px-1 pt-2" />}
    </div>
  )
}
