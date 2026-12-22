/**
 * The Home page where the owner picks which app opens or receives an item another app handed over.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { Launch } from "@envoyos/react-host/Launch"
import { Preferences } from "@envoyos/react-host/Preferences"
import { previewState } from "@envoyos/react-host/Preview"
import { bindTheme } from "@envoyos/ui/theme"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"

import { IntentScreen } from "../../../features/intents/screens/IntentScreen.tsx"
import { homeRuntime } from "../../../lib/atomRegistry.ts"
import { PreviewMount } from "../../../preview/mount.tsx"
import { previewApp, type Scenario, scenarios } from "../../../preview/scenarios.ts"

/**
 * The `/intent/$intentId` route. Only the owner may pick: Core refuses a guest, and the page says so.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/intent/$intentId")({ component: IntentRoute })

function Message({ title, text }: { readonly title: string; readonly text: string }) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-3 p-6 text-center">
      <h1 role="alert" className="text-lg font-semibold tracking-tight">{title}</h1>
      <p className="max-w-xs text-sm text-pretty text-fg-muted">{text}</p>
      <a className="text-sm text-accent underline" href="/auth">Sign in</a>
    </main>
  )
}

function Intent({ session, id }: { readonly session: SystemBootstrap; readonly id: string }) {
  const [runtime] = useState(() => homeRuntime(session))
  useEffect(() => runtime.revoke, [runtime])

  if (session.actor.kind !== "owner") {
    return <Message title="Owner access required" text="Only the workspace owner can send items between apps." />
  }

  return (
    <runtime.Boundary>
      <Preferences surface="home" preview={false} theme={bindTheme}>
        <IntentScreen id={id} />
      </Preferences>
    </runtime.Boundary>
  )
}

function IntentRoute() {
  const { intentId } = Route.useParams()
  // The gate returns one of the names it was given. It reads the scenario on this route too, not only at `/`.
  const scenario = previewState(previewApp, scenarios, true) as Scenario | null

  if (scenario) return <PreviewMount scenario={scenario} page="intent" />

  return (
    <Launch
      surface="home"
      signedOut={<Message title="Sign in to continue" text="Sign in to Home, then open this link again." />}
    >
      {(session) => <Intent session={session} id={intentId} />}
    </Launch>
  )
}
