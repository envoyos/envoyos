import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CacheScreen() {
  const { rows } = useScreen()
  const counters = Object.fromEntries(rows.map((row) => [String(row.name), Number(row.value)]))
  const { hits, misses, remoteHits = 0 } = counters
  const rate = (hits + remoteHits) / (hits + misses)

  return (
    <ResourceList layout="metrics" caption={(row) => [row.source]}>
      <Breakdown
        label={rate.toLocaleString(undefined, { style: "percent", maximumFractionDigits: 1 }) + " cache hit rate"}
        groups={[["Local hits", hits], ["Remote hits", remoteHits], ["Misses", misses - remoteHits]]}
      />
    </ResourceList>
  )
}
