/**
 * The account page: opens the screen for the current mode.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { ConfirmIdentity } from "@envoyos/react-host/ConfirmIdentity"
import { Button } from "@envoyos/ui/button"
import { useLayoutEffect, useState } from "react"

import { homeConfirm } from "../atoms/confirm.ts"
import type { AccountHost } from "../hooks/useCeremony.ts"
import { AccountMode, isSetupLink, modeOf, type OwnerProfile } from "../model/accountMode.ts"
import { RestoreScreen } from "./RestoreScreen.tsx"
import { SetupScreen } from "./SetupScreen.tsx"
import { SignInScreen } from "./SignInScreen.tsx"

function SetupClosed() {
  const local = location.hostname.endsWith(".localhost")
  const command = local ? "pnpm dev setup" : "envoyos setup --reopen"

  return (
    <AccessPanel showHeader={false}>
      <section>
        <h1>Setup window closed</h1>
        <p>
          Run <code>{command}</code> on the host to open another 10 minutes.
        </p>
        {local
          ? (
            <p>
              For the fixture stack, add <code>--fixtures</code>.
            </p>
          )
          : (
            <p>
              On Dokploy, run <code>node /opt/agent.mjs setup --reopen</code> inside the agent.
            </p>
          )}
        <Button variant="primary" onClick={() => location.reload()}>Check again</Button>
      </section>
    </AccessPanel>
  )
}

/**
 * Pick the screen from the URL the page opened with, or `opened` in its place, and the owner profile. Invitation fragments leave the address
 * bar once read, and a setup link drops `?setup` once setup is complete.
 *
 * @stability unstable
 * @category screens
 * @since 0.0.1
 */
export function AccountScreen({ profile, host, opened }: {
  readonly profile: OwnerProfile | null | undefined
  readonly host: AccountHost
  readonly opened?: { readonly search: string; readonly hash: string } | undefined
}) {
  const [url] = useState(() => opened ?? { search: location.search, hash: location.hash })
  const mode = modeOf(url, profile)

  useLayoutEffect(() => {
    const fragment = new URLSearchParams(url.hash.slice(1))
    if (fragment.get("invite") || fragment.get("claim")) {
      history.replaceState(history.state, "", location.pathname + location.search)
    }
  }, [url])

  useLayoutEffect(() => {
    if (!isSetupLink(url) || profile?.setup !== "complete") return

    const next = new URL(location.href)
    next.searchParams.delete("setup")
    history.replaceState(history.state, "", next.pathname + next.search)
  }, [profile, url])

  const screen = AccountMode.$match(mode, {
    Opening: () => (
      <AccessPanel showHeader={false}>
        <p role="status">Opening workspace…</p>
      </AccessPanel>
    ),
    Unreachable: () => (
      <AccessPanel showHeader={false}>
        <section>
          <h1>Couldn’t reach the workspace</h1>
          <p>Check your connection. The server may still be starting.</p>
          <Button variant="primary" onClick={() => location.reload()}>Try again</Button>
        </section>
      </AccessPanel>
    ),
    SetupClosed: () => <SetupClosed />,
    Setup: (setup) => <SetupScreen mode={setup} host={host} />,
    Restore: (restore) => <RestoreScreen mode={restore} host={host} />,
    SignIn: (signIn) => <SignInScreen mode={signIn} owner={profile ?? undefined} host={host} />,
    Claim: (claim) => <SignInScreen mode={claim} owner={profile ?? undefined} host={host} />,
    Invitation: (invitation) => <SignInScreen mode={invitation} owner={profile ?? undefined} host={host} />
  })

  return (
    <>
      {screen}
      <ConfirmIdentity atoms={homeConfirm} />
    </>
  )
}
