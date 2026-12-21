import { createFileRoute } from "@tanstack/react-router"
import { GuestsScreen } from "../../features/access/screens/GuestsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/guests")({
  staticData: { page: "guests", detailPage: true },
  loader: preloadView("guests"),
  component: GuestsScreen
})
