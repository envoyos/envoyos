import { createFileRoute } from "@tanstack/react-router"
import { EventsScreen } from "../../features/execution/screens/EventsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/events")({
  staticData: { page: "events", detailPage: true },
  loader: preloadView("events"),
  component: EventsScreen
})
