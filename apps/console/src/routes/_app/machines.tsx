import { createFileRoute } from "@tanstack/react-router"
import { MachinesScreen } from "../../features/platform/screens/MachinesScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/machines")({
  staticData: { page: "machines", detailPage: true },
  loader: preloadView("machines"),
  component: MachinesScreen
})
