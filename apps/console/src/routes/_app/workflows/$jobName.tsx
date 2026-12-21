import { createFileRoute } from "@tanstack/react-router"

import { WorkflowScreen } from "../../../features/execution/screens/WorkflowScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/workflows/$jobName")({
  staticData: { page: "workflows", detailPage: true },
  loader: preloadView("workflows"),
  component: WorkflowScreen
})
