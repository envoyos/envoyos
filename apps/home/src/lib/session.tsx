/**
 * The session every signed-in page renders in: the bootstrap read, the runtime, preferences and browser telemetry.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { BrowserTelemetry } from "@envoyos/react-host/BrowserTelemetry"
import { Launch } from "@envoyos/react-host/Launch"
import { useOwner } from "@envoyos/react-host/Owner"
import { Preferences } from "@envoyos/react-host/Preferences"
import { origins } from "@envoyos/react/Branding"
import { bindTheme } from "@envoyos/ui/theme"
import { lazy, type ReactNode, Suspense, useEffect, useState } from "react"

import { ClockFormat } from "../components/ClockFormat.tsx"
import { homeRuntime } from "./atomRegistry.ts"

// It runs after the page is up, so the identity endpoints stay out of the first download.
const RenewSession = lazy(() =>
  import("../features/account/components/RenewSession.tsx").then((module) => ({ default: module.RenewSession }))
)

function Scope({ session, children }: { readonly session?: SystemBootstrap; readonly children: ReactNode }) {
  const [runtime] = useState(() => homeRuntime(session))
  useEffect(() => runtime.revoke, [runtime])

  return (
    <runtime.Boundary>
      <Preferences surface="home" preview={false} theme={bindTheme}>
        <ClockFormat>{children}</ClockFormat>
        {session?.actor.kind === "owner" && (
          <Suspense fallback={null}>
            <RenewSession />
          </Suspense>
        )}
      </Preferences>
    </runtime.Boundary>
  )
}

// A workspace that has no owner yet cannot answer the bootstrap read, so setup comes before the outage message.
function Unavailable({ fallback }: { readonly fallback: ReactNode }) {
  const owner = useOwner(false, "home")
  const setup = owner && owner.setup !== "complete"

  useEffect(() => {
    if (setup) location.replace("/auth?setup")
  }, [setup])

  return owner === undefined || setup ? null : fallback
}

/**
 * Read the session, then render `children` with the session's runtime and preferences. Signed out, `signedOut`
 * renders with a runtime of its own that holds no session. Pages read the session with `useLaunch`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Session({ signedOut, children }: { readonly signedOut: ReactNode; readonly children: ReactNode }) {
  return (
    <Launch
      surface="home"
      signedOut={<Scope>{signedOut}</Scope>}
      unavailable={(fallback) => <Unavailable fallback={fallback} />}
    >
      {(session) => (
        <>
          <Scope session={session}>{children}</Scope>
          <BrowserTelemetry origin={origins("home").api} csrf={session.csrf} revision={session.revision} />
        </>
      )}
    </Launch>
  )
}
