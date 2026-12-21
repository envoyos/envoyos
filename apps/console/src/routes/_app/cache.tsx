import { createFileRoute } from "@tanstack/react-router"
import { CacheScreen } from "../../features/data/screens/CacheScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/cache")({
  staticData: { page: "cache", detailPage: false },
  loader: preloadView("cache"),
  component: CacheScreen
})
