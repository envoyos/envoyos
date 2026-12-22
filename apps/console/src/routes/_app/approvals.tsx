/**
 * The Approvals page: requests waiting for the owner's decision.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { approvalsAtom } from "../../features/execution/atoms/approvals.ts"
import { ExecutionSkeleton } from "../../features/execution/components/ExecutionSkeleton.tsx"
import { ApprovalsScreen } from "../../features/execution/screens/ApprovalsScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { listSearch } from "../../lib/routeSearch.ts"

/**
 * Loads the pending approvals. `?id=` opens one beside the list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/approvals")({
  staticData: { page: "approvals", detailPage: true },
  validateSearch: listSearch,
  loader: ({ context }) => preload(context.registry, approvalsAtom),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: ApprovalsScreen
})
