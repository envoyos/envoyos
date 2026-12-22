/**
 * The Metrics page: workspace health, or one or more apps, over one time window.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { metricsAtom } from "../../features/observability/atoms/metrics.ts"
import { ObservabilitySkeleton } from "../../features/observability/components/ObservabilitySkeleton.tsx"
import { MetricsScreen } from "../../features/observability/screens/MetricsScreen.tsx"
import { preload } from "../../lib/preload.ts"
import { parseRoute } from "../../lib/routeView.ts"

/**
 * Loads the metrics for the time window and app filter in the URL.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/metrics")({
  staticData: { page: "metrics", detailPage: true },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ context, location }) => {
    const { view } = parseRoute(location.href, "metrics")

    return preload(context.registry, metricsAtom(view.since, view.app))
  },
  pendingComponent: ObservabilitySkeleton,
  errorComponent: RouteFailure,
  component: MetricsScreen
})
