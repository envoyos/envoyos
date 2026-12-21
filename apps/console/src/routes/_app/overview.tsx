import { createFileRoute } from "@tanstack/react-router"
import { OverviewScreen } from "../../features/home/screens/OverviewScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/overview")({
  staticData: { page: "overview" },
  loader: preloadView("overview"),
  component: OverviewScreen
})
