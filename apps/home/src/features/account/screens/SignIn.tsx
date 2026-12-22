/**
 * The `/auth` page: the live account flow, or a preview scenario.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { useOwner } from "@envoyos/react-host/Owner"
import { installation } from "@envoyos/react/Branding"

import { useSignInHead } from "../../../lib/signInHead.ts"
import { PreviewMount } from "../../../preview/mount.tsx"
import type { Scenario } from "../../../preview/scenarios.ts"
import { isSetupLink } from "../model/accountMode.ts"
import { LiveAccount } from "./LiveAccount.tsx"

const opening = (
  <AccessPanel showHeader={false}>
    <p role="status">Opening workspace…</p>
  </AccessPanel>
)

/**
 * The account screen for the owner's setup state, or the preview scenario behind `?preview`.
 * @internal
 */
export function SignIn({ scenario, localPreview }: { scenario: Scenario | null; localPreview: boolean }) {
  const profile = useOwner(!!scenario || localPreview, "auth")
  const setup = profile ? profile.setup !== "complete" : isSetupLink(location)

  useSignInHead(
    profile?.setup === "recovery"
      ? "Recover workspace"
      : setup
      ? "Set up workspace"
      : installation?.apps.auth?.seoTitle ?? "Sign in"
  )

  // The preview and its made-up world load only behind `?preview`.
  if (scenario) return <PreviewMount scenario={scenario} page="auth" />
  if (localPreview) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <a href="?preview">Preview Account</a>
      </main>
    )
  }
  if (profile === undefined) return opening

  return <LiveAccount profile={profile} />
}
