/**
 * Applications.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { ApplicationsScreen } from "../../../features/records/screens/ApplicationsScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Applications route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(platform)/applications/$appId")({
  loader: preloadView,
  component: ApplicationsScreen
})
