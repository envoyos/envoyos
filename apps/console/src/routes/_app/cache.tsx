/**
 * The Cache page: request outcomes, cache occupancy and lifetime settings.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { cacheAtom } from "../../features/data/atoms/cache.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { CacheScreen } from "../../features/data/screens/CacheScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the cache readings and settings.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/cache")({
  staticData: { page: "cache", detailPage: false },
  loader: ({ context }) => preload(context.registry, cacheAtom),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: CacheScreen
})
