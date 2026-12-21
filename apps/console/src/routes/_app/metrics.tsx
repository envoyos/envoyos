import { createFileRoute } from "@tanstack/react-router"
import { MetricsScreen } from "../../features/observability/screens/MetricsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/metrics")({
  staticData: { page: "metrics", detailPage: true },
  loader: preloadView("metrics"),
  component: MetricsScreen
})
