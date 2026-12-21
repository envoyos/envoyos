import { createFileRoute } from "@tanstack/react-router"
import { LogsScreen } from "../../features/observability/screens/LogsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/logs")({
  staticData: { page: "logs" },
  loader: preloadView("logs"),
  component: LogsScreen
})
