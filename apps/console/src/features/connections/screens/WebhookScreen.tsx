/**
 * One webhook: whether it is on, its address and signing key, and what went through it.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { useParams } from "@tanstack/react-router"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { NotFound } from "../../../components/NotFound.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { configureWebhook, webhooksAtom } from "../atoms/webhooks.ts"
import { AccountName } from "../components/RecordCells.tsx"
import { RecordDetails } from "../components/RecordDetails.tsx"
import { ReplaceKeyDialog } from "../components/ReplaceKeyDialog.tsx"
import { WebhookAddress } from "../components/WebhookAddress.tsx"
import { WebhookDeliveries } from "../components/WebhookDeliveries.tsx"
import { refusalReason, refusedLately, type Webhook } from "../model/webhook.ts"
import { webhookActions } from "../model/webhookActions.ts"

// Turning it off is undone from its toast, so neither direction asks first.
function Power({ webhook }: { webhook: Webhook }) {
  const { notify } = useScreen()
  const configure = useWrite(configureWebhook(webhook.id))

  // Undo runs before the list refreshes, so it sends the version this write returned.
  const change = (enabled: boolean, version: number): Promise<void> =>
    configure.submit({ enabled, version }).then((exit) => {
      if (Exit.isFailure(exit)) return

      notify(
        enabled ? webhookActions.enable.receipt : webhookActions.disable.receipt,
        enabled ? undefined : { label: "Undo", run: () => void change(true, exit.value) }
      )
    })

  return (
    <SettingsRow
      title="On"
      hint={failureTag(configure.result) === "Conflict"
        ? "This webhook changed since you opened it. Try again."
        : configure.message()}
    >
      <Switch
        aria-label="On"
        checked={configure.pending ? !webhook.enabled : webhook.enabled}
        disabled={configure.pending}
        onCheckedChange={(enabled) => void change(enabled, webhook.version)}
      />
    </SettingsRow>
  )
}

function Details({ webhook }: { webhook: Webhook }) {
  const { href } = useScreen()
  const format = useFormat()
  const [replacing, setReplacing] = useState(false)
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])

  const account = accounts.find(({ id }) => id === webhook.connection)
  const { provider } = webhook

  return (
    <div className="grid gap-6">
      {webhook.enabled && refusedLately(webhook, Date.now()) && (
        <Alert
          tone="warning"
          action={<Button size="sm" variant="secondary" onClick={() => setReplacing(true)}>Replace key</Button>}
        >
          Refused a call {webhook.lastRejected && format.ago(webhook.lastRejected, Date.now())}.{" "}
          {refusalReason(webhook)}
        </Alert>
      )}
      <SettingsList>
        <Power webhook={webhook} />
        {webhook.app && (
          <SettingsRow title="Sends events from">
            <AppLabel app={webhook.app} />
          </SettingsRow>
        )}
        {webhook.destination && (
          <SettingsRow title="Sends to">
            <span className="wrap-anywhere">{webhook.destination}</span>
          </SettingsRow>
        )}
        {provider && webhook.connection && (
          <>
            <SettingsRow title="Receives events from">
              <a
                className="inline-flex min-w-0 underline-offset-2 hover:underline"
                href={href("accounts", webhook.connection)}
              >
                <AccountName provider={provider}>{account?.label ?? providerLabel("account", provider)}</AccountName>
              </a>
            </SettingsRow>
            <SettingsRow
              stacked
              title="Address"
              hint={"Paste it into " + providerLabel("account", provider) + "’s webhook settings."}
            >
              <WebhookAddress provider={provider} id={webhook.id} />
            </SettingsRow>
          </>
        )}
        <SettingsRow title="Events">
          <span className="wrap-anywhere">{webhook.events.join(", ")}</span>
        </SettingsRow>
        <SettingsRow title="Signing key">
          <Button size="sm" variant="secondary" onClick={() => setReplacing(true)}>
            {webhookActions.rotate.label}
          </Button>
        </SettingsRow>
      </SettingsList>
      <WebhookDeliveries webhook={webhook.id} />
      <RecordDetails
        rows={[
          ["Calls refused", webhook.rejected ? format.number(webhook.rejected) : undefined],
          ["Last refused", webhook.lastRejected ? format.dateTime(webhook.lastRejected) : undefined],
          ["ID", <Identifier key="id" value={webhook.id} />]
        ]}
      />
      {replacing && <ReplaceKeyDialog webhook={webhook} close={() => setReplacing(false)} />}
    </div>
  )
}

/**
 * The webhook the route names, keyed by its id so no write result follows the owner to another webhook. The list
 * route renders the pending and failure states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookScreen() {
  const { webhookId } = useParams({ from: "/_app/webhooks/$webhookId" })
  const { href, view, name } = useScreen()
  const result = useAtomValue(webhooksAtom)
  const webhook = Option.getOrElse(AsyncResult.value(result), () => []).find(({ id }) => id === webhookId)

  if (!webhook) {
    return AsyncResult.isSuccess(result) && (
      <NotFound
        title="We couldn’t find this webhook"
        description="It may have been removed."
        back={{ href: href(view.page), label: "Back to " + name.toLowerCase() }}
      />
    )
  }

  return <Details key={webhook.id} webhook={webhook} />
}
