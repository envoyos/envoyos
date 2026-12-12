import { createFileRoute } from "@tanstack/react-router"
import { AlertsScreen } from "../../features/observability/screens/AlertsScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/alerts")({
  staticData: { page: "alerts", detailPage: true },
  loader: preloadView("alerts"),
  component: AlertsScreen
})
