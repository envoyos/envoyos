/**
 * The Home page where the owner picks which app opens or receives an item another app handed over.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { createFileRoute } from "@tanstack/react-router"

import { RouteMessage } from "../../../components/RouteMessage.tsx"
import { IntentScreen } from "../../../features/intents/screens/IntentScreen.tsx"
import { Session } from "../../../lib/session.tsx"

/**
 * The `/intent/$intentId` route. Only the owner may pick: Core refuses a guest, and the page says so.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/intent/$intentId")({
  component: IntentRoute,
  staticData: { preview: "intent" }
})

function Intent({ id }: { readonly id: string }) {
  const launch = useLaunch()

  if (launch?.session.actor.kind !== "owner") {
    return (
      <RouteMessage title="Owner access required" text="Only the workspace owner can send items between apps." signIn />
    )
  }

  return <IntentScreen id={id} />
}

function IntentRoute() {
  const { intentId } = Route.useParams()

  return (
    <Session
      signedOut={<RouteMessage title="Sign in to continue" text="Sign in to Home, then open this link again." signIn />}
    >
      <Intent id={intentId} />
    </Session>
  )
}
