import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { cacheAtom } from "../../features/data/atoms/cache.ts"
import { DataPending } from "../../features/data/components/DataPending.tsx"
import { CacheScreen } from "../../features/data/screens/CacheScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * The Cache page reads its own data and owns its loading and failure states.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/cache")({
  staticData: { page: "cache", detailPage: false, ownsData: true },
  loader: ({ context }) => preload(context.registry, cacheAtom),
  pendingComponent: DataPending,
  errorComponent: RouteFailure,
  component: CacheScreen
})
