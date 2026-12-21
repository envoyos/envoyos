import { createFileRoute } from "@tanstack/react-router"
import { UpdatesScreen } from "../../features/settings/screens/UpdatesScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/updates")({
  staticData: { page: "updates", detailPage: true },
  loader: preloadView("updates"),
  component: UpdatesScreen
})
