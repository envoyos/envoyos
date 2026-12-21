import { createFileRoute } from "@tanstack/react-router"
import { SettingsScreen } from "../../features/settings/screens/SettingsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/settings")({
  staticData: { page: "settings", detailPage: true },
  loader: preloadView("settings"),
  component: SettingsScreen
})
