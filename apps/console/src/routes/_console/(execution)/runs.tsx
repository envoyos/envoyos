/**
 * Runs.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { RunsScreen } from "../../../features/records/screens/RunsScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Runs route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(execution)/runs")({ loader: preloadView, component: RunsScreen })
