/**
 * Distributed trace.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { WorkspaceRoute } from "../features/shell/screens/WorkspaceRoute.tsx"
import { preloadView } from "../lib/view.ts"

/**
 * Open a trace directly in the waterfall.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/traces/$traceId")({ loader: preloadView, component: WorkspaceRoute })
