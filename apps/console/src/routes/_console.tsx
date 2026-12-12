/**
 * Persistent Console layout.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { WorkspaceRoute } from "../features/shell/screens/WorkspaceRoute.tsx"

/**
 * Keep navigation mounted across page transitions.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console")({ component: WorkspaceRoute })
