/**
 * The Home page where the owner picks which app opens or receives an item another app handed over.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { createFileRoute } from "@tanstack/react-router"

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

function Message({ title, text }: { readonly title: string; readonly text: string }) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-3 p-6 text-center">
      <h1 role="alert" className="text-lg font-semibold tracking-tight">{title}</h1>
      <p className="max-w-xs text-sm text-pretty text-fg-muted">{text}</p>
      <a className="text-sm text-accent underline" href="/auth">Sign in</a>
    </main>
  )
}

function Intent({ id }: { readonly id: string }) {
  const launch = useLaunch()

  if (launch?.session.actor.kind !== "owner") {
    return <Message title="Owner access required" text="Only the workspace owner can send items between apps." />
  }

  return <IntentScreen id={id} />
}

function IntentRoute() {
  const { intentId } = Route.useParams()

  return (
    <Session signedOut={<Message title="Sign in to continue" text="Sign in to Home, then open this link again." />}>
      <Intent id={intentId} />
    </Session>
  )
}
