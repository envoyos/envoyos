/**
 * Cache counters for the Cache page.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

/**
 * Hits, misses, occupancy and entry lifetimes since the server started.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const cacheAtom = EnvoyosApiClient.query("workspaceMaintenance", "cache", {
  reactivityKeys: queryKeys.cache.list,
  timeToLive: "1 minute"
})
