/**
 * Separate request outcomes from cache occupancy and lifetime settings.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { cacheAtom } from "../atoms/cache.ts"
import { CacheReadings } from "../components/CacheReadings.tsx"
import { CacheSkeleton } from "../components/DataSkeletons.tsx"

/**
 * The cache statistics since the server started.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CacheScreen() {
  return (
    <QueryState atom={cacheAtom} name="cache" pending={<CacheSkeleton />}>
      {(stats) => <CacheReadings stats={stats} />}
    </QueryState>
  )
}
