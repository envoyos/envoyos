import { createFileRoute } from "@tanstack/react-router"
import { McpScreen } from "../../features/intelligence/screens/McpScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/mcp")({
  staticData: { page: "mcp", detailPage: true },
  loader: preloadView("mcp"),
  component: McpScreen
})
