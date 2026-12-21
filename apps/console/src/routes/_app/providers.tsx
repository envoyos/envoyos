import { createFileRoute } from "@tanstack/react-router"
import { ProvidersScreen } from "../../features/intelligence/screens/ProvidersScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/providers")({
  staticData: { page: "providers" },
  loader: preloadView("providers"),
  component: ProvidersScreen
})
