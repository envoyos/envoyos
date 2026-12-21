import { createFileRoute } from "@tanstack/react-router"

import { AgentRunScreen } from "../../../features/intelligence/screens/AgentRunScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/agent-runs/$runId")({
  staticData: { page: "agent-runs", detailPage: true },
  loader: preloadView("agent-runs"),
  component: AgentRunScreen
})
