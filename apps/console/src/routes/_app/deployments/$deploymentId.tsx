import { createFileRoute } from "@tanstack/react-router"

import { DeploymentScreen } from "../../../features/platform/screens/DeploymentScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/deployments/$deploymentId")({
  staticData: { page: "deployments", detailPage: true },
  loader: preloadView("deployments"),
  component: DeploymentScreen
})
