import { createFileRoute } from "@tanstack/react-router"
import { DevicesScreen } from "../../features/access/screens/DevicesScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/devices")({
  staticData: { page: "devices", detailPage: true },
  loader: preloadView("devices"),
  component: DevicesScreen
})
