/**
 * The activity timeline across every installed app.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { createFileRoute } from "@tanstack/react-router"

import { ActivityScreen } from "../../features/activity/screens/ActivityScreen.tsx"
import { Session } from "../../lib/session.tsx"

/**
 * The `/activity` route. Only the owner reads it: Core refuses a guest, and the page says so.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/activity")({
  component: ActivityRoute,
  staticData: { preview: "activity" }
})

function Message({ title, text, link }: { readonly title: string; readonly text: string; readonly link?: boolean }) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-3 p-6 text-center">
      <h1 role="alert" className="text-lg font-semibold tracking-tight">{title}</h1>
      <p className="max-w-xs text-sm text-pretty text-fg-muted">{text}</p>
      {link && <a className="text-sm text-accent underline" href="/auth">Sign in</a>}
    </main>
  )
}

function Activity() {
  const launch = useLaunch()

  if (launch?.session.actor.kind !== "owner") {
    return <Message title="Owner access required" text="Only the workspace owner can see activity across apps." />
  }

  return <ActivityScreen desktop="/" />
}

function ActivityRoute() {
  return (
    <Session signedOut={<Message title="Sign in to continue" text="Sign in to Home to see activity." link />}>
      <Activity />
    </Session>
  )
}
