/**
 * The Executions page: tool call history, the review of a pending call and the run of an approved one.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { executionsAtom } from "../../features/connections/atoms/approvals.ts"
import { ConnectionsSkeleton } from "../../features/connections/components/ConnectionsSkeleton.tsx"
import { ExecutionsScreen } from "../../features/connections/screens/ExecutionsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the tool call history.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/executions")({
  staticData: { page: "executions", detailPage: true },
  loader: ({ context }) => preload(context.registry, executionsAtom),
  pendingComponent: ConnectionsSkeleton,
  errorComponent: RouteFailure,
  component: ExecutionsScreen
})
