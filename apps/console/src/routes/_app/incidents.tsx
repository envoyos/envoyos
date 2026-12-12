import { createFileRoute } from "@tanstack/react-router"
import { IncidentsScreen } from "../../features/observability/screens/IncidentsScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/incidents")({
  staticData: { page: "incidents", detailPage: true },
  loader: preloadView("incidents"),
  component: IncidentsScreen
})
