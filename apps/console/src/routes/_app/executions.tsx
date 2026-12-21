import { createFileRoute } from "@tanstack/react-router"
import { ExecutionsScreen } from "../../features/connections/screens/ExecutionsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/executions")({
  staticData: { page: "executions", detailPage: true },
  loader: preloadView("executions"),
  component: ExecutionsScreen
})
