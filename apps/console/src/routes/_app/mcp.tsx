/**
 * The MCP page: connected clients, their sessions and grants, the tool catalogue and call history.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import {
  mcpCatalogueAtom,
  mcpClientsAtom,
  mcpGrantsAtom,
  mcpHistoryAtom,
  mcpSessionsAtom
} from "../../features/intelligence/atoms/mcp.ts"
import { IntelligenceSkeleton } from "../../features/intelligence/components/IntelligenceSkeleton.tsx"
import { McpScreen } from "../../features/intelligence/screens/McpScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the clients, sessions, grants, catalogue and history.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/mcp")({
  staticData: { page: "mcp" },
  loader: ({ context }) =>
    preload(context.registry, mcpClientsAtom, mcpSessionsAtom, mcpGrantsAtom, mcpCatalogueAtom, mcpHistoryAtom),
  pendingComponent: IntelligenceSkeleton,
  errorComponent: RouteFailure,
  component: McpScreen
})
