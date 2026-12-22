/**
 * One webhook endpoint: its admission switch, signing key and recent deliveries.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { webhookDeliveriesAtom, webhooksAtom } from "../../../features/connections/atoms/webhooks.ts"
import { WebhookScreen } from "../../../features/connections/screens/WebhookScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Loads the list and the endpoint's deliveries. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/webhooks/$webhookId")({
  staticData: { page: "webhooks", detailPage: true },
  loader: ({ context, params }) => preload(context.registry, webhooksAtom, webhookDeliveriesAtom(params.webhookId)),
  errorComponent: RouteFailure,
  component: WebhookScreen
})
