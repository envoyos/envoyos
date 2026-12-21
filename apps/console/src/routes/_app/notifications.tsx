import { createFileRoute } from "@tanstack/react-router"
import { NotificationsScreen } from "../../features/settings/screens/NotificationsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/notifications")({
  staticData: { page: "notifications", detailPage: true },
  loader: preloadView("notifications"),
  component: NotificationsScreen
})
