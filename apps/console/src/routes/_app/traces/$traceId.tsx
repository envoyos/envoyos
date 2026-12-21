import { createFileRoute } from "@tanstack/react-router"
import { TracesScreen } from "../../../features/observability/screens/TracesScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/traces/$traceId")({
  staticData: { page: "traces" },
  loader: preloadView("traces"),
  component: TracesScreen
})
