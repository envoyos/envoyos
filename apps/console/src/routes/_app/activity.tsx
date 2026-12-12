import { createFileRoute } from "@tanstack/react-router"
import { ActivityScreen } from "../../features/activity/screens/ActivityScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/activity")({
  staticData: { page: "activity", detailPage: true },
  loader: preloadView("activity"),
  component: ActivityScreen
})
