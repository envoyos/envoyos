import { createFileRoute } from "@tanstack/react-router"

import { WebhookScreen } from "../../../features/connections/screens/WebhookScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/webhooks/$webhookId")({
  staticData: { page: "webhooks", detailPage: true },
  loader: preloadView("webhooks"),
  component: WebhookScreen
})
