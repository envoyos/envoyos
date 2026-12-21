import { createFileRoute } from "@tanstack/react-router"
import { WebhooksScreen } from "../../features/connections/screens/WebhooksScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/webhooks")({
  staticData: { page: "webhooks", detailPage: true },
  loader: preloadView("webhooks"),
  component: WebhooksScreen
})
