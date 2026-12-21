import { createFileRoute } from "@tanstack/react-router"
import { DeploymentsScreen } from "../../features/platform/screens/DeploymentsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/deployments")({
  staticData: { page: "deployments", detailPage: true },
  loader: preloadView("deployments"),
  component: DeploymentsScreen
})
