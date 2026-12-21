import { createFileRoute } from "@tanstack/react-router"
import { SessionsScreen } from "../../features/access/screens/SessionsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/sessions")({
  staticData: { page: "sessions", detailPage: true },
  loader: preloadView("sessions"),
  component: SessionsScreen
})
