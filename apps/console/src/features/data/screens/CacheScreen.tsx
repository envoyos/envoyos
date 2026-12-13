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

  return (
    <>
      <Breakdown
        label={rate.toLocaleString(undefined, { style: "percent", maximumFractionDigits: 1 }) + " cache hit rate"}
        groups={[["Local hits", hits], ["Remote hits", remoteHits], ["Misses", misses - remoteHits]]}
      />
      <StatGrid />
    </>
  )
}
