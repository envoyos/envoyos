import { createFileRoute } from "@tanstack/react-router"
import { InfrastructureScreen } from "../../features/platform/screens/InfrastructureScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/infrastructure")({
  staticData: { page: "infrastructure" },
  loader: preloadView("infrastructure"),
  component: InfrastructureScreen
})
