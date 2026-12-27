/**
 * How often the cache saves a read, how full it is and what went wrong.
 * @stability unstable
 * @since 0.0.1
 */
import type { CacheStatistics } from "@envoyos/api/Workspace"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleAlertIcon, MemoryIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { humanize } from "../../../lib/humanize.ts"
import { Readings } from "../../platform/components/Readings.tsx"
import { ShareBar } from "./ShareBar.tsx"

/**
 * The share of requests the cache answered, its size, and the counters that help find a fault.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CacheReadings({ stats }: { stats: typeof CacheStatistics.Type }) {
  const format = useFormat()

  const fresh = Math.max(0, stats.misses - stats.remoteHits)
  const saved = stats.hits + stats.remoteHits
  const requests = saved + fresh
  const errors = stats.errors + stats.remoteErrors
  const server = stats.profile === "local" ? "cache server" : humanize(stats.profile)

  return (
    <PageColumn kind="list" className="grid max-w-[860px] gap-4 pb-16">
      <SettingsList aria-label="Cache">
        <div className="grid gap-4 px-4 py-4">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <strong className="text-2xl leading-8 font-medium tracking-tight text-ink tabular-nums">
              {requests ? format.percent(saved / requests) : "No requests yet"}
            </strong>
            {requests > 0 && (
              <span className="text-[13px] text-fg-muted">
                of {format.number(requests)} requests answered from the cache
              </span>
            )}
          </p>
          <ShareBar
            label="Where answers came from"
            parts={[
              {
                key: "memory",
                name: "Memory",
                value: format.number(stats.hits),
                amount: stats.hits,
                color: "bg-chart-1"
              },
              ...stats.profile === "local" ? [] : [{
                key: "remote",
                name: server,
                value: format.number(stats.remoteHits),
                amount: stats.remoteHits,
                color: "bg-chart-3"
              }],
              { key: "fresh", name: "Read again", value: format.number(fresh), amount: fresh, color: "bg-sun" }
            ]}
          />
        </div>
        <SettingsRow
          icon={<MemoryIcon />}
          title={format.number(stats.size) + " of " + format.number(stats.capacity) + " answers kept"}
          hint={stats.evictions > 0 ? format.number(stats.evictions) + " removed to make room" : undefined}
        >
          <Progress
            className="w-40"
            aria-label="Cache space in use"
            value={stats.capacity ? 100 * stats.size / stats.capacity : 0}
          />
        </SettingsRow>
        {errors > 0 && (
          <SettingsRow
            role="alert"
            icon={<CircleAlertIcon className="text-warning" />}
            title={errors === 1 ? "1 cache error" : format.number(errors) + " cache errors"}
            hint={stats.remoteErrors > 0
              ? "Apps keep working, only slower. Check " + server + " in Services."
              : "Apps keep working, only slower."}
          />
        )}
      </SettingsList>
      <Disclosure label="Details">
        <div className="rounded-xl bg-panel px-4 py-2 shadow-card">
          <Readings
            items={[
              ["Loads", format.number(stats.loads)],
              ["Waits", format.number(stats.waits)],
              ["Load errors", format.number(stats.errors)],
              ["Cache server errors", format.number(stats.remoteErrors)],
              ["Settings kept for", format.duration(stats.settingsTtlMs)],
              ["Search results kept for", format.duration(stats.searchTtlMs)]
            ]}
          />
        </div>
      </Disclosure>
    </PageColumn>
  )
}
