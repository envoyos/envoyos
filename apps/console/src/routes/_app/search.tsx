import { createFileRoute } from "@tanstack/react-router"
import { SearchScreen } from "../../features/data/screens/SearchScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/search")({
  staticData: { page: "search", detailPage: false },
  loader: preloadView("search"),
  component: SearchScreen
})
