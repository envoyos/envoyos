/**
 * The Agents page: emergency controls for the installation and each app.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { agentsAtom } from "../../features/intelligence/atoms/agents.ts"
import { IntelligenceSkeleton } from "../../features/intelligence/components/IntelligenceSkeleton.tsx"
import { AgentsScreen } from "../../features/intelligence/screens/AgentsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the agent controls of the installation and its apps.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/agents")({
  staticData: { page: "agents" },
  loader: ({ context }) => preload(context.registry, agentsAtom),
  pendingComponent: IntelligenceSkeleton,
  errorComponent: RouteFailure,
  component: AgentsScreen
})
