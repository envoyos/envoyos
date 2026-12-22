/**
 * One workflow run and its history.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { runAtom, runHistoryAtom } from "../../../features/execution/atoms/runs.ts"
import { ExecutionSkeleton } from "../../../features/execution/components/ExecutionSkeleton.tsx"
import { RunScreen } from "../../../features/execution/screens/RunScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the run by its ID, so a run outside the newest page still opens.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/runs/$runId")({
  staticData: { page: "runs", detailPage: true },
  loader: ({ context, params }) => preload(context.registry, runAtom(params.runId), runHistoryAtom(params.runId)),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: RunScreen
})
