import { createFileRoute } from "@tanstack/react-router"

import { IncidentScreen } from "../../../features/observability/screens/IncidentScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/incidents/$incidentId")({
  staticData: { page: "incidents", detailPage: true },
  loader: preloadView("incidents"),
  component: IncidentScreen
})
