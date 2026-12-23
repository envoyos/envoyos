/**
 * The Queues page: queue lanes and the worker policies that drain them.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { queuedRunsAtom } from "../../features/execution/atoms/runs.ts"
import { workerPoliciesAtom } from "../../features/execution/atoms/workerPolicies.ts"
import { ExecutionSkeleton } from "../../features/execution/components/ExecutionSkeleton.tsx"
import { QueuesScreen } from "../../features/execution/screens/QueuesScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { listSearch } from "../../lib/routeSearch.ts"

/**
 * Loads one page of unfinished runs and the worker policies. `?before=` holds the server cursor of the page.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/queues")({
  staticData: { page: "queues" },
  validateSearch: listSearch,
  loaderDeps: ({ search }) => ({ before: search.before ?? "" }),
  loader: ({ context, deps }) => preload(context.registry, queuedRunsAtom(deps.before), workerPoliciesAtom),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: QueuesScreen
})
