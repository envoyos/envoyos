import { Breakdown } from "../../../components/Breakdown.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CacheScreen() {
  const { rows } = useScreen()
  const counters = Object.fromEntries(rows.map((row) => [String(row.name), Number(row.value)]))
  const { hits = 0, misses = 0, remoteHits = 0 } = counters
  const rate = (hits + remoteHits) / Math.max(1, hits + misses)

  const labels: Record<string, string> = {
    hits: "Local hits",
    misses: "Origin reads",
    size: "Entries",
    remoteHits: "Remote hits",
    capacity: "Entry limit",
    settingsTtlMs: "Settings lifetime",
    searchTtlMs: "Search lifetime",
    profile: "Provider"
  }
  const items = rows.map((row) => ({
    ...row,
    name: labels[String(row.name)] ?? row.name,
    value: row.name === "misses"
      ? Math.max(0, misses - remoteHits)
      : String(row.name).endsWith("TtlMs")
      ? Number(row.value) / 1000 + " s"
      : row.value
  }))
  return (
    <>
      <Breakdown
        label={rate.toLocaleString(undefined, { style: "percent", maximumFractionDigits: 1 }) + " cache hit rate"}
        groups={[["Local hits", hits], ["Remote hits", remoteHits], ["Misses", misses - remoteHits]]}
      />
      <StatGrid items={items} />
    </>
  )
}
