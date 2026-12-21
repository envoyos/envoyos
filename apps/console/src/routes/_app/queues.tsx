import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { queuedRunsAtom } from "../../features/execution/atoms/runs.ts"
import { workerPoliciesAtom } from "../../features/execution/atoms/workerPolicies.ts"
import { ExecutionSkeleton } from "../../features/execution/components/ExecutionSkeleton.tsx"
import { QueuesScreen } from "../../features/execution/screens/QueuesScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/queues")({
  staticData: { page: "queues", ownsData: true },
  loader: ({ context }) => preload(context.registry, queuedRunsAtom, workerPoliciesAtom),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: QueuesScreen
})
