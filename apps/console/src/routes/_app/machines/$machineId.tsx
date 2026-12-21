import { createFileRoute } from "@tanstack/react-router"

import { MachineScreen } from "../../../features/platform/screens/MachineScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/machines/$machineId")({
  staticData: { page: "machines", detailPage: true },
  loader: preloadView("machines"),
  component: MachineScreen
})
