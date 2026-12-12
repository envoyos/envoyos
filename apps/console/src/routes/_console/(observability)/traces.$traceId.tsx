/**
 * Traces.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { TracesScreen } from "../../../features/records/screens/TracesScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Traces route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(observability)/traces/$traceId")({
  loader: preloadView,
  component: TracesScreen
})
