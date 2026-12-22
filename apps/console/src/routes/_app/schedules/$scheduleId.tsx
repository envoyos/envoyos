/**
 * One schedule and its run history.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { scheduleHistoryAtom, schedulesAtom } from "../../../features/execution/atoms/schedules.ts"
import { ScheduleScreen } from "../../../features/execution/screens/ScheduleScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the list and the schedule's history. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/schedules/$scheduleId")({
  staticData: { page: "schedules", detailPage: true },
  loader: ({ context, params }) => preload(context.registry, schedulesAtom, scheduleHistoryAtom(params.scheduleId)),
  errorComponent: RouteFailure,
  component: ScheduleScreen
})
