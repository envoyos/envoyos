/**
 * One connected account: which apps use it, how it signs in, and what it was used for.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { Input } from "@envoyos/ui/input"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useParams } from "@tanstack/react-router"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom, renameAccount } from "../atoms/accounts.ts"
import { AccessSwitches } from "../components/AccessSwitches.tsx"
import { RecentRequests } from "../components/RecentRequests.tsx"
import { RecordDetails } from "../components/RecordDetails.tsx"
import { useAccountActions } from "../components/useAccountActions.tsx"
import { type Account, accountHealth } from "../model/account.ts"
import { accountActions } from "../model/accountActions.ts"

function Rename({ account }: { account: Account }) {
  const { notify } = useScreen()
  const rename = useWrite(renameAccount(account.id))
  const [label, setLabel] = useState(account.label)
  const next = label.trim()
  const changed = next !== account.label && next !== ""

  return (
    <SettingsRow title="Name" hint={rename.message()}>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (!changed) return

          void rename.submit({ label: next, description: account.description ?? "" }).then((exit) => {
            if (Exit.isSuccess(exit)) notify("Name saved")
          })
        }}
      >
        <Input
          aria-label="Name"
          className="w-52"
          maxLength={128}
          value={label}
          onChange={(event) => setLabel(event.currentTarget.value)}
        />
        {changed && <Button type="submit" size="sm" loading={rename.pending}>Save</Button>}
      </form>
    </SettingsRow>
  )
}

function Details({ account }: { account: Account }) {
  const format = useFormat()
  const controls = useAccountActions(account)
  const { test, reconnect, disconnect } = accountActions

  const health = accountHealth(account)
  const connected = disconnect.available(account)
  const service = providerLabel("account", account.provider)
  const signIn = account.provider === "openapi"
    ? account.oauth ? "Signs in on its own page" : "To change its key, disconnect it and add it again"
    : account.oauth
    ? "Signed in with " + service
    : account.provider === "workspace"
    ? "Built in"
    : "Uses a key"

  return (
    <div className="grid gap-6">
      {health === "Needs reconnecting" && (
        <Alert
          tone="warning"
          action={reconnect.available(account) && (
            <Button size="sm" loading={controls.reconnecting} onClick={controls.reconnect}>Reconnect</Button>
          )}
        >
          {service} no longer accepts this sign-in. Apps wait until you reconnect.
        </Alert>
      )}
      {health === "Having trouble" && (
        <Alert tone="warning">{service} is refusing requests right now. EnvoyOS keeps trying.</Alert>
      )}
      {connected && (
        <SettingsList title="Apps that can use it" level={3}>
          <AccessSwitches account={account} />
        </SettingsList>
      )}
      <SettingsList title="Account" level={3}>
        <Rename key={account.label} account={account} />
        {(reconnect.available(account) || test.available(account) || account.provider === "openapi") && (
          <SettingsRow
            title="Sign-in"
            hint={signIn + (account.checked ? ". Checked " + format.ago(account.checked, Date.now()) + "." : ".")}
          >
            {test.available(account) && (
              <Button size="sm" variant="secondary" loading={controls.checking} onClick={controls.check}>
                Check now
              </Button>
            )}
            {reconnect.available(account) && health !== "Needs reconnecting" && (
              <Button size="sm" variant="secondary" loading={controls.reconnecting} onClick={controls.reconnect}>
                {account.oauth ? "Reconnect" : "Change key"}
              </Button>
            )}
          </SettingsRow>
        )}
        {connected && (
          <SettingsRow title="Disconnect" hint="Apps stop using it right away.">
            <Button size="sm" variant="danger-soft" onClick={controls.disconnect}>Disconnect</Button>
          </SettingsRow>
        )}
      </SettingsList>
      <RecentRequests match={(request) => request.connection === account.id} />
      <RecordDetails
        rows={[
          ["Service", service],
          ["Signed in as", account.subject],
          ["Address", account.origin],
          ["Allowed", account.scopes?.join(", ")],
          ["Connected", account.createdAt ? format.dateTime(account.createdAt) : undefined],
          ["ID", <Identifier key="id" value={account.id} />]
        ]}
      />
      {controls.dialog}
    </div>
  )
}

/**
 * The account the route names. The list route renders its pending and failure states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AccountScreen() {
  const { connectionId } = useParams({ from: "/_app/accounts/$connectionId" })
  const { href, view, name } = useScreen()
  const result = useAtomValue(accountsAtom)
  const account = Option.getOrElse(AsyncResult.value(result), () => []).find(({ id }) => id === connectionId)

  if (!account) {
    return AsyncResult.isSuccess(result) && (
      <NotFound
        title="We couldn’t find this account"
        description="It may have been removed."
        back={{ href: href(view.page), label: "Back to " + name.toLowerCase() }}
      />
    )
  }

  return <Details key={account.id} account={account} />
}
