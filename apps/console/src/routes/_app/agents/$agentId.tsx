import { createFileRoute } from "@tanstack/react-router"

import { AgentScreen } from "../../../features/intelligence/screens/AgentScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/agents/$agentId")({
  staticData: { page: "agents", detailPage: true },
  loader: preloadView("agents"),
  component: AgentScreen
})
