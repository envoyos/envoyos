import { createFileRoute } from "@tanstack/react-router"
import { AgentsScreen } from "../../features/intelligence/screens/AgentsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/agents")({
  staticData: { page: "agents" },
  loader: preloadView("agents"),
  component: AgentsScreen
})
