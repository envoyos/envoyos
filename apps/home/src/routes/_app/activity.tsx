/**
 * The activity timeline across every installed app.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { createFileRoute } from "@tanstack/react-router"

import { RouteMessage } from "../../components/RouteMessage.tsx"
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

function Activity() {
  const launch = useLaunch()

  if (launch?.session.actor.kind !== "owner") {
    return <RouteMessage title="Owner access required" text="Only the workspace owner can see activity across apps." />
  }

  return <ActivityScreen desktop="/" />
}

function ActivityRoute() {
  return (
    <Session signedOut={<RouteMessage title="Sign in to continue" text="Sign in to Home to see activity." signIn />}>
      <Activity />
    </Session>
  )
}
