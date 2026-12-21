/**
 * Cache counters for the Cache page.
 * @stability unstable
 * @since 0.0.1
 */
import { CacheStatistics } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"

import { previewQuery, previewView } from "../../../atoms/preview.ts"

const decodeStatistics = Schema.decodeUnknownEffect(CacheStatistics)

/**
 * Hits, misses, occupancy and entry lifetimes since the server started.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const cacheAtom = previewQuery(
  EnvoyosApiClient.query("workspaceMaintenance", "cache", {
    reactivityKeys: queryKeys.cache.list,
    timeToLive: "1 minute"
  }),
  (preview, get) =>
    preview.list(previewView("cache"), get).pipe(
      Effect.flatMap((rows) => decodeStatistics(Object.fromEntries(rows.map((row) => [String(row.name), row.value]))))
    )
)
