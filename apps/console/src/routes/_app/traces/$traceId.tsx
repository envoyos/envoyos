/**
 * One trace, open beside the trace list.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { traceAtom } from "../../../features/observability/atoms/traces.ts"
import { ObservabilitySkeleton } from "../../../features/observability/components/ObservabilitySkeleton.tsx"
import { TracesScreen } from "../../../features/observability/screens/TracesScreen.tsx"
import { preload } from "../../../lib/preload.ts"
import { parseRoute } from "../../../lib/routeView.ts"

/**
 * Loads the trace for the time window in the URL. Its header shows the trace ID, since a trace has no name.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/traces/$traceId")({
  staticData: { page: "traces", detailPage: true, recordHeading: true, title: "Trace" },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location, params }) =>
    preload(context.registry, traceAtom(params.traceId)(parseRoute(location.href, "traces").view.since)),
  pendingComponent: ObservabilitySkeleton,
  errorComponent: RouteFailure,
  component: TracesScreen
})
