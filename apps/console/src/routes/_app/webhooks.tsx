import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { webhooksAtom } from "../../features/connections/atoms/webhooks.ts"
import { ConnectionsSkeleton } from "../../features/connections/components/ConnectionsSkeleton.tsx"
import { WebhooksScreen } from "../../features/connections/screens/WebhooksScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/webhooks")({
  staticData: { page: "webhooks", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, webhooksAtom),
  pendingComponent: ConnectionsSkeleton,
  errorComponent: RouteFailure,
  component: WebhooksScreen
})
