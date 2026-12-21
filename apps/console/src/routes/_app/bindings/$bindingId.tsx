import { createFileRoute } from "@tanstack/react-router"

import { BindingScreen } from "../../../features/connections/screens/BindingScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/bindings/$bindingId")({
  staticData: { page: "bindings", detailPage: true },
  loader: preloadView("bindings"),
  component: BindingScreen
})
