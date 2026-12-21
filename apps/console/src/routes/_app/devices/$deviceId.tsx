import { createFileRoute } from "@tanstack/react-router"

import { DeviceScreen } from "../../../features/access/screens/DeviceScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/devices/$deviceId")({
  staticData: { page: "devices", detailPage: true },
  loader: preloadView("devices"),
  component: DeviceScreen
})
