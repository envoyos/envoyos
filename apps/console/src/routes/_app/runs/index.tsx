import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { runsAtom } from "../../../features/execution/atoms/runs.ts"
import { ExecutionSkeleton } from "../../../features/execution/components/ExecutionSkeleton.tsx"
import { RunsScreen } from "../../../features/execution/screens/RunsScreen.tsx"
import { preload } from "../../../lib/preload.ts"
import { listSearch } from "../../../lib/routeSearch.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/runs/")({
  staticData: { page: "runs", ownsData: true },
  validateSearch: listSearch,
  loaderDeps: ({ search }) => ({ before: search.before ?? "" }),
  loader: ({ context, deps }) => preload(context.registry, runsAtom(deps.before)),
  pendingComponent: ExecutionSkeleton,
  errorComponent: RouteFailure,
  component: RunsScreen
})
