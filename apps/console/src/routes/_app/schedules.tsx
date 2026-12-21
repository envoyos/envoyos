import { createFileRoute } from "@tanstack/react-router"
import { SchedulesScreen } from "../../features/execution/screens/SchedulesScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/schedules")({
  staticData: { page: "schedules", detailPage: true },
  loader: preloadView("schedules"),
  component: SchedulesScreen
})
