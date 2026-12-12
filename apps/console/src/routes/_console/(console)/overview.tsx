/**
 * Overview.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { OverviewScreen } from "../../../features/records/screens/OverviewScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Overview route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(console)/overview")({ loader: preloadView, component: OverviewScreen })
