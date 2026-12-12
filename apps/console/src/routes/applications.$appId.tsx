/**
 * Application activity.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { WorkspaceRoute } from "../features/shell/screens/WorkspaceRoute.tsx"
import { preloadView } from "../lib/view.ts"

/**
 * Resolve the registered application before showing related activity.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/applications/$appId")({ loader: preloadView, component: WorkspaceRoute })
