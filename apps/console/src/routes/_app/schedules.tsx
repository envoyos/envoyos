import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { schedulesAtom } from "../../features/execution/atoms/schedules.ts"
import { ExecutionSkeleton } from "../../features/execution/components/ExecutionSkeleton.tsx"
import { SchedulesScreen } from "../../features/execution/screens/SchedulesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/schedules")({
  staticData: { page: "schedules", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, schedulesAtom),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: SchedulesScreen
})
