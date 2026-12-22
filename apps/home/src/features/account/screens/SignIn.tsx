/**
 * The `/auth` page: the live account flow, or a preview scenario.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { useOwner } from "@envoyos/react-host/Owner"
import { installation } from "@envoyos/react/Branding"
import { lazy, Suspense } from "react"

import { useSignInHead } from "../../../lib/signInHead.ts"
import { isSetupLink } from "../model/accountMode.ts"
import { LiveAccount } from "./LiveAccount.tsx"

const Preview = lazy(() =>
  import("../../../preview/AccountPreview.tsx").then((module) => ({ default: module.Preview }))
)

const opening = (
  <AccessPanel showHeader={false}>
    <p role="status">Opening workspace…</p>
  </AccessPanel>
)

/** @internal */
export function SignIn({ scenario, localPreview }: { scenario: string | null; localPreview: boolean }) {
  const profile = useOwner(!!scenario || localPreview, "auth")
  const setup = profile ? profile.setup !== "complete" : isSetupLink(location) || scenario === "setup"

  useSignInHead(
    profile?.setup === "recovery"
      ? "Recover workspace"
      : setup
      ? "Set up workspace"
      : installation?.apps.auth?.seoTitle ?? "Sign in"
  )

  if (scenario) {
    return (
      <Suspense fallback={null}>
        <Preview scenario={scenario} />
      </Suspense>
    )
  }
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
