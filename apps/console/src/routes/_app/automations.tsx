import { createFileRoute } from "@tanstack/react-router"
import { AutomationsScreen } from "../../features/execution/screens/AutomationsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/automations")({
  staticData: { page: "automations" },
  loader: preloadView("automations"),
  component: AutomationsScreen
})
