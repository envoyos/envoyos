/**
 * The Agent runs page: agent runs, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { agentRunsAtom } from "../../features/intelligence/atoms/agents.ts"
import { IntelligenceSkeleton } from "../../features/intelligence/components/IntelligenceSkeleton.tsx"
import { AgentRunsScreen } from "../../features/intelligence/screens/AgentRunsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the agent runs and shows the open run beside the list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/agent-runs")({
  staticData: { page: "agent-runs", detailPage: true },
  loader: ({ context }) => preload(context.registry, agentRunsAtom),
  pendingComponent: IntelligenceSkeleton,
  errorComponent: RouteFailure,
  component: AgentRunsScreen
})
