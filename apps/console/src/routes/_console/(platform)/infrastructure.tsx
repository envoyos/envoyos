/**
 * Resources.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { ResourceScreen } from "../../../features/records/screens/ResourceScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Resources route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(platform)/infrastructure")({
  loader: preloadView,
  staticData: { detailPage: true },
  component: () => <ResourceScreen layout="metrics" />
})
