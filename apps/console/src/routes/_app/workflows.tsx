import { createFileRoute } from "@tanstack/react-router"
import { WorkflowsScreen } from "../../features/execution/screens/WorkflowsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/workflows")({
  staticData: { page: "workflows", detailPage: true },
  loader: preloadView("workflows"),
  component: WorkflowsScreen
})
