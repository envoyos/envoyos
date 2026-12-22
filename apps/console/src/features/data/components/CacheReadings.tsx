/**
 * Cache hit rate, capacity and load diagnostics.
 * @stability unstable
 * @since 0.0.1
 */
import type { CacheStatistics } from "@envoyos/api/Workspace"
import { useFormat } from "@envoyos/ui/format-provider"
import { DatabaseIcon, ZapIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"

import { humanize } from "../../../lib/humanize.ts"
import { Reading, ReadingPanel } from "./ReadingPanel.tsx"

/**
 * Request outcomes, occupancy and lifetimes from one statistics read.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CacheReadings({ stats }: { stats: typeof CacheStatistics.Type }) {
  const format = useFormat()
  const count = (name: Exclude<keyof typeof CacheStatistics.Type, "profile">) => stats[name]
  const local = count("hits")
  const remote = count("remoteHits")
  const origin = Math.max(0, count("misses") - remote)
  const requests = local + remote + origin
  const size = count("size")
  const limit = count("capacity")
  const diagnostics = [
    ["loads", "Loads"],
    ["waits", "Waits"],
    ["errors", "Load errors"],
    ["remoteErrors", "Remote errors"]
  ] as const
  const readings = diagnostics

  return (
    <div className="grid gap-4 px-3 py-4 @min-[720px]:px-[22px]">
      <div className="grid gap-4 @min-[850px]:grid-cols-[1.25fr_1fr]">
        <ReadingPanel
          heading="Cache hit rate"
          icon={<ZapIcon className="text-icon" size={16} />}
          rate={requests ? (local + remote) / requests : null}
        >
          <Reading label="Total requests" value={format.number(requests)} />
          {([["Local hits", local], ["Remote hits", remote], ["Read from source", origin]] as const).map((
            [label, amount]
          ) => (
            <Reading
              key={label}
              label={label}
              value={format.number(amount)}
              share={requests ? amount / requests : undefined}
            />
          ))}
        </ReadingPanel>
        <ReadingPanel
          heading="Capacity"
          icon={<DatabaseIcon className="text-icon" size={16} />}
          action={<span className="text-xs text-fg-muted">{humanize(stats.profile)}</span>}
        >
          <div className="grid grid-cols-[1fr_auto] gap-2.5 py-2.5">
            <dt className="text-xs text-fg-muted">Entries</dt>
            <dd className="font-medium">
              {format.number(size)} <span className="text-fg-muted">of {format.number(limit)}</span>
            </dd>
            <dd className="col-span-full">
              <Progress aria-label="Entries in use" value={limit ? size / limit * 100 : 0} />
            </dd>
          </div>
          <Reading label="Evictions" value={format.number(count("evictions"))} />
          <Reading label="Settings lifetime" value={format.duration(count("settingsTtlMs"))} />
          <Reading label="Search lifetime" value={format.duration(count("searchTtlMs"))} />
        </ReadingPanel>
      </div>
      {readings.length > 0 && (
        <dl className="grid grid-cols-2 gap-4 rounded-xl border border-hairline px-4 py-3 @min-[620px]:grid-cols-4">
          {readings.map(([key, label]) => (
            <div key={key}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className={key.toLowerCase().includes("errors") && count(key) ? "mt-1 text-warning-fg" : "mt-1"}>
                {format.number(count(key))}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
