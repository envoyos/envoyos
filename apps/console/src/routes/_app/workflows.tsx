/**
 * The Workflows page: every job an app declares.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { jobsAtom } from "../../features/execution/atoms/jobs.ts"
import { ExecutionSkeleton } from "../../features/execution/components/ExecutionSkeleton.tsx"
import { WorkflowsScreen } from "../../features/execution/screens/WorkflowsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the jobs and shows the open one beside the list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/workflows")({
  staticData: { page: "workflows", detailPage: true },
  loader: ({ context }) => preload(context.registry, jobsAtom),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: WorkflowsScreen
})
