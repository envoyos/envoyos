/**
 * The live account flow on its own registry.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { rememberReturn } from "@envoyos/client/ReturnPath"
import { createRuntime } from "@envoyos/react/Runtime"
import { useEffect, useState } from "react"

import { renewOnReturn } from "../../../lib/homeGrant.ts"
import { enterSetup } from "../../setup/model/enterSetup.ts"
import type { AccountHost } from "../hooks/useCeremony.ts"
import type { OwnerProfile } from "../model/accountMode.ts"
import { homeSignIn } from "../model/resumeTarget.ts"
import { AccountScreen } from "./AccountScreen.tsx"

// Signing in to Home is a chain of redirects that ends in a cookie. The page needs no answer from it, so a request can
// follow the chain and the setup stays open. Without the cookie the setup page offers the sign-in itself.
const openSetup = () => {
  const signIn = homeSignIn()

  return fetch(signIn, { mode: "no-cors", credentials: "include", cache: "no-store" }).then(enterSetup, () => {
    rememberReturn("login", "/setup")
    location.replace(signIn)
  })
}

const live: AccountHost = { leave: (url) => location.replace(url), renew: renewOnReturn, openSetup }

/**
 * The account screen with the browser's identity transport. Its registry lives as long as the page.
 *
 * @stability unstable
 * @category screens
 * @since 0.0.1
 */
export function LiveAccount({ profile }: { readonly profile: OwnerProfile | null | undefined }) {
  const [runtime] = useState(() => createRuntime({ app: "auth", principal: "anonymous", grantRevision: "auth" }))

  useEffect(() => runtime.revoke, [runtime])

  return (
    <runtime.Boundary>
      <AccountScreen profile={profile} host={live} />
    </runtime.Boundary>
  )
}
