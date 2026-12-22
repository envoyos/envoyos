/**
 * The Traces page: request traces.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { tracesAtom } from "../../../features/observability/atoms/traces.ts"
import { ObservabilitySkeleton } from "../../../features/observability/components/ObservabilitySkeleton.tsx"
import { TracesScreen } from "../../../features/observability/screens/TracesScreen.tsx"
import { preload } from "../../../lib/preload.ts"
import { parseRoute } from "../../../lib/routeView.ts"

/**
 * Loads the traces that match the filters in the URL.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/traces/")({
  staticData: { page: "traces" },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location }) => preload(context.registry, tracesAtom(parseRoute(location.href, "traces").view)),
  pendingComponent: ObservabilitySkeleton,
  errorComponent: RouteFailure,
  component: TracesScreen
})
