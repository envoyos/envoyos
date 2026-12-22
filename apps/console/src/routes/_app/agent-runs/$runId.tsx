/**
 * One agent run, open beside the agent run list.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { agentRunAtom, agentRunsAtom } from "../../../features/intelligence/atoms/agents.ts"
import { AgentRunScreen } from "../../../features/intelligence/screens/AgentRunScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the list and the open run. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/agent-runs/$runId")({
  staticData: { page: "agent-runs", detailPage: true },
  loader: ({ context, params }) => preload(context.registry, agentRunsAtom, agentRunAtom(params.runId)),
  errorComponent: RouteFailure,
  component: AgentRunScreen
})
