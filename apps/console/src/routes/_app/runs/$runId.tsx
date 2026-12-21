import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { runAtom, runHistoryAtom } from "../../../features/execution/atoms/runs.ts"
import { ExecutionSkeleton } from "../../../features/execution/components/ExecutionSkeleton.tsx"
import { RunScreen } from "../../../features/execution/screens/RunScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/runs/$runId")({
  staticData: { page: "runs", detailPage: true, ownsData: true },
  loader: ({ context, params }) => preload(context.registry, runAtom(params.runId), runHistoryAtom(params.runId)),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: RunScreen
})
