import { createFileRoute } from "@tanstack/react-router"

import { ScheduleScreen } from "../../../features/execution/screens/ScheduleScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/schedules/$scheduleId")({
  staticData: { page: "schedules", detailPage: true },
  loader: preloadView("schedules"),
  component: ScheduleScreen
})
