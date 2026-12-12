/**
 * Audit log.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { TableScreen } from "../../../features/records/screens/TableScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Audit log route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(access)/audit")({ loader: preloadView, component: TableScreen })
