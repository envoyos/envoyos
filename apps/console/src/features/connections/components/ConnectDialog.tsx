/**
 * Connect an account: pick a service, sign in or paste a key, choose which apps may use it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Dialog, DialogContent } from "@envoyos/ui/dialog"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import {
  authorizeApi,
  connectPosthog,
  connectWorkspace,
  discoverApi,
  importOpenApi,
  oauthConsent,
  saveToken
} from "../atoms/accounts.ts"
import type { Account } from "../model/account.ts"
import { AccessStep } from "./AccessStep.tsx"
import { ApiImport } from "./ApiImport.tsx"
import { ServiceGrid } from "./ServiceGrid.tsx"
import { SignInForm } from "./SignInForm.tsx"

/**
 * One dialog for the whole path. `current` renews an account instead of adding one, and `account` opens at the last
 * step for an account that just returned from its sign-in page. An app's `requirement` skips the first step, and
 * `granted` then takes the new account in place of the last one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ConnectDialog({ provider: initial, current, account, requirement, granted, close }: {
  provider?: string | undefined
  current?: Account | undefined
  account?: string | undefined
  requirement?: typeof Requirement.Type | undefined
  granted?: ((account: string) => void) | undefined
  close: () => void
}) {
  const { notify } = useScreen()
  const [provider, setProvider] = useState(requirement?.provider ?? current?.provider ?? initial)
  const [connected, setConnected] = useState(account)
  // The steps write through these atoms, so the dialog stays open until a write settles.
  const busy = [
    useAtomValue(oauthConsent).waiting,
    useAtomValue(saveToken).waiting,
    useAtomValue(connectPosthog).waiting,
    useAtomValue(connectWorkspace).waiting,
    useAtomValue(importOpenApi).waiting,
    useAtomValue(discoverApi).waiting,
    useAtomValue(authorizeApi).waiting
  ].includes(true)

  function saved(id: string) {
    if (!current && !granted) return setConnected(id)

    if (current) notify("Account reconnected")
    close()
    granted?.(id)
  }

  const back = requirement || current || initial ? undefined : () => setProvider(undefined)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent showClose={!busy} className="sm:w-[480px]">
        {connected
          ? <AccessStep account={connected} />
          : !provider
          ? <ServiceGrid pick={setProvider} />
          : provider === "openapi"
          ? <ApiImport requirement={requirement} back={back} saved={saved} />
          : <SignInForm provider={provider} current={current} requirement={requirement} back={back} saved={saved} />}
      </DialogContent>
    </Dialog>
  )
}
