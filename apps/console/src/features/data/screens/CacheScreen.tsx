/**
 * Separate request outcomes from cache occupancy and lifetime settings.
 * @stability unstable
 * @since 0.0.1
 */
import { DatabaseIcon, ZapIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/records.ts"
import { Reading, ReadingPanel } from "../components/ReadingPanel.tsx"

/** @internal */
export function CacheScreen() {
  const { rows } = useScreen()
  if (!rows.length) return <p role="status" className="p-5 text-fg-muted">No cache readings yet.</p>

  const stats = new Map(rows.map(({ name, value }) => [String(name), value]))
  const count = (name: string) => Number(stats.get(name) ?? 0)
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
  const readings = diagnostics.filter(([key]) => stats.has(key))

  return (
    <div className="grid gap-4 px-3 py-4 @min-[720px]:px-[22px]">
      <div className="grid gap-4 @min-[850px]:grid-cols-[1.25fr_1fr]">
        <ReadingPanel
          heading="Cache hit rate"
          icon={<ZapIcon className="text-icon" size={16} />}
          rate={requests ? (local + remote) / requests : null}
        >
          <Reading label="Total requests" value={requests.toLocaleString()} />
          {([["Local hits", local], ["Remote hits", remote], ["Origin reads", origin]] as const).map((
            [label, amount]
          ) => (
            <Reading
              key={label}
              label={label}
              value={amount.toLocaleString()}
              share={requests ? amount / requests : undefined}
            />
          ))}
        </ReadingPanel>
        <ReadingPanel
          heading="Capacity"
          icon={<DatabaseIcon className="text-icon" size={16} />}
          action={<span className="text-xs text-fg-muted">{humanize(String(stats.get("profile") ?? ""))}</span>}
        >
          <div className="grid grid-cols-[1fr_auto] gap-2.5 py-2.5">
            <dt className="text-xs text-fg-muted">Entries</dt>
            <dd className="font-medium">
              {size.toLocaleString()} <span className="text-fg-muted">of {limit.toLocaleString()}</span>
            </dd>
            <dd className="col-span-full">
              <Progress aria-label="Entries in use" value={limit ? size / limit * 100 : 0} />
            </dd>
          </div>
          <Reading label="Evictions" value={count("evictions").toLocaleString()} />
          <Reading label="Settings lifetime" value={count("settingsTtlMs") / 1000 + " s"} />
          <Reading label="Search lifetime" value={count("searchTtlMs") / 1000 + " s"} />
        </ReadingPanel>
      </div>
      {readings.length > 0 && (
        <dl className="grid grid-cols-2 gap-4 rounded-xl border border-hairline px-4 py-3 @min-[620px]:grid-cols-4">
          {readings.map(([key, label]) => (
            <div key={key}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className={key.toLowerCase().includes("errors") && count(key) ? "mt-1 text-warning-fg" : "mt-1"}>
                {count(key).toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
