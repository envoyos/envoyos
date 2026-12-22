/**
 * Local account scenarios without live credentials. The screens are the live ones; their identity atoms answer from
 * an in-memory transport on the preview's own registry.
 * @stability unstable
 * @since 0.0.1
 */
import { PreviewPanel } from "@envoyos/react-host/Preview"
import { createRuntime } from "@envoyos/react/Runtime"
import { Cause } from "effect"
import { useEffect, useState } from "react"

import { credentialsAtom, identityTransportAtom } from "../features/account/atoms/identity.ts"
import type { AccountHost } from "../features/account/hooks/useCeremony.ts"
import { AccountMode } from "../features/account/model/accountMode.ts"
import { failureCopy, verificationFailed } from "../features/account/model/failureCopy.ts"
import { SetupScreen } from "../features/account/screens/SetupScreen.tsx"
import { SignInScreen, type SignInStart } from "../features/account/screens/SignInScreen.tsx"
import { scenarios } from "./accountScenarios.ts"
import { previewCodes, previewCredentials, previewPairing, previewTransport } from "./identity.ts"

// Leaving the page would reach the live API, so a finished ceremony opens the signed-in scenario instead.
const host: AccountHost = { leave: () => location.assign("?preview=signed"), renew: () => {} }

const failed = (tag: string) => ({ text: failureCopy(Cause.fail({ _tag: tag }), verificationFailed), error: true })

const starts: Record<string, SignInStart> = {
  pairing: {
    status: { text: "Approve only if you requested this pairing." },
    review: { code: "1A2B-3C4D-5E6F-7A8B", request: previewPairing }
  },
  codes: { codes: previewCodes, signedIn: true },
  denied: { status: failed("Unauthorized") },
  limited: { status: failed("RateLimited") },
  unavailable: { status: failed("Unavailable") },
  signed: { signedIn: true, status: { text: "Signed in." } }
}

function modeOf(scenario: string) {
  if (scenario === "invitation") return AccountMode.Invitation({ link: "preview".padEnd(43, "x") })

  const page = scenario === "recover" || scenario === "invite" || scenario === "passkeys" || scenario === "pairing"
    ? scenario
    : undefined

  return AccountMode.SignIn({ page })
}

/**
 * Render a scenario with the live screens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Preview({ scenario }: { scenario: string }) {
  const [runtime] = useState(() => {
    const preview = createRuntime({ app: "auth", principal: "preview", grantRevision: "preview" })
    preview.registry.set(identityTransportAtom, previewTransport)
    preview.registry.set(credentialsAtom, previewCredentials)

    return preview
  })

  useEffect(() => runtime.revoke, [runtime])

  return (
    <>
      <runtime.Boundary>
        {scenario === "setup" ?
          <SetupScreen mode={AccountMode.Setup({ protection: "browser", remaining: undefined })} host={host} /> :
          <SignInScreen key={scenario} mode={modeOf(scenario)} host={host} start={starts[scenario]} />}
      </runtime.Boundary>
      <PreviewPanel app="Account" scenarios={scenarios} state={scenario} />
    </>
  )
}
