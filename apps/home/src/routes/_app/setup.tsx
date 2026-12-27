/**
 * What the owner sets up right after creating the workspace.
 * @stability unstable
 * @since 0.0.1
 */
import { useLaunch } from "@envoyos/react-host/Launch"
import { createFileRoute } from "@tanstack/react-router"
import { useCallback } from "react"

import { RouteMessage } from "../../components/RouteMessage.tsx"
import { SetupPage } from "../../features/setup/screens/SetupPage.tsx"
import { SetupWizard } from "../../features/setup/screens/SetupWizard.tsx"
import { Session } from "../../lib/session.tsx"

/**
 * Setup page.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/setup")({ component: SetupRoute, staticData: { preview: "setup" } })

function OwnerSetup() {
  const launch = useLaunch()
  // The desktop reads the bootstrap again, which then no longer sends the owner here.
  const done = useCallback(() => location.assign("/"), [])

  if (launch?.session.actor.kind !== "owner") {
    return <RouteMessage title="Owner access required" text="Only the workspace owner can set it up." />
  }

  return <SetupWizard onDone={done} />
}

function SetupRoute() {
  return (
    <SetupPage preview={false}>
      <Session signedOut={<RouteMessage title="Sign in to continue" text="Sign in to Home to set it up." signIn />}>
        <OwnerSetup />
      </Session>
    </SetupPage>
  )
}
