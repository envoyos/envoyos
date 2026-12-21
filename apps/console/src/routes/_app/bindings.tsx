import { createFileRoute } from "@tanstack/react-router"
import { BindingsScreen } from "../../features/connections/screens/BindingsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/bindings")({
  staticData: { page: "bindings", detailPage: true },
  loader: preloadView("bindings"),
  component: BindingsScreen
})
