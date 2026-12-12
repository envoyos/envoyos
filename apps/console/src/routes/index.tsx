/**
 * Console overview.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { WorkspaceRoute } from "../features/shell/screens/WorkspaceRoute.tsx"
import { preloadView } from "../lib/view.ts"

/**
 * Start the overview on the first visit.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/")({ loader: preloadView, component: WorkspaceRoute })
