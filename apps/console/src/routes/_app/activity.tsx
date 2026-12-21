import { createFileRoute } from "@tanstack/react-router"
import { ActivityScreen } from "../../features/activity/screens/ActivityScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/activity")({
  staticData: { page: "activity" },
  loader: preloadView("activity"),
  component: ActivityScreen
})
