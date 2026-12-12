/**
 * Webhooks.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"
import { ResourceScreen } from "../../../features/records/screens/ResourceScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * Webhooks route.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_console/(connections)/webhooks")({
  loader: preloadView,
  staticData: { detailPage: true },
  component: () => <ResourceScreen layout="catalog" />
})
