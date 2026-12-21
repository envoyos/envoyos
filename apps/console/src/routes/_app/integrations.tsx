import { createFileRoute } from "@tanstack/react-router"
import { IntegrationsScreen } from "../../features/connections/screens/IntegrationsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/integrations")({
  staticData: { page: "integrations" },
  loader: preloadView("integrations"),
  component: IntegrationsScreen
})
