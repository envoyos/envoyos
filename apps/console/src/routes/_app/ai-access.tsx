import { createFileRoute } from "@tanstack/react-router"
import { RoleAccessScreen } from "../../features/intelligence/screens/RoleAccessScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/ai-access")({
  staticData: { page: "ai-access" },
  loader: preloadView("ai-access"),
  component: RoleAccessScreen
})
