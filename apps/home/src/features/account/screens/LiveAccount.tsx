/**
 * The live account flow on its own registry.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { createRuntime } from "@envoyos/react/Runtime"
import { useEffect, useState } from "react"

import { renewOnReturn } from "../../../lib/homeGrant.ts"
import type { AccountHost } from "../hooks/useCeremony.ts"
import type { OwnerProfile } from "../model/accountMode.ts"
import { AccountScreen } from "./AccountScreen.tsx"

const live: AccountHost = { leave: (url) => location.replace(url), renew: renewOnReturn }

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
