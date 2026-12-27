/**
 * Signed webhooks to and from other services.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { providerLabel } from "../../../lib/providers.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { webhooksAtom } from "../atoms/webhooks.ts"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { WebhookDialog } from "../components/WebhookDialog.tsx"
import { webhookList, webhookRecord } from "../model/listings.tsx"
import { type Webhook, webhookRow } from "../model/webhook.ts"

function Webhooks({ webhooks }: { webhooks: ReadonlyArray<Webhook> }) {
  const { webhookId } = useParams({ strict: false })
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])
  const [adding, add] = useState(false)

  const now = Date.now()
  const rows = webhooks.map((webhook) =>
    webhookRow(
      webhook,
      accounts.find(({ id }) => id === webhook.connection)?.label ??
        (webhook.provider ? providerLabel("account", webhook.provider) : ""),
      now
    )
  )

  return (
    <>
      <ResourceList
        listing={webhookList}
        record={webhookRecord}
        rows={rows}
        selected={rows.find(({ id }) => id === webhookId)}
        action={
          <Button size="sm" onClick={() => add(true)}>
            <PlusIcon size={14} />
            Add webhook
          </Button>
        }
      />
      {adding && <WebhookDialog close={() => add(false)} />}
    </>
  )
}

/**
 * List the owner's webhooks. The open webhook's route renders its page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhooksScreen() {
  return (
    <QueryState atom={webhooksAtom} name="webhooks" pending={<ConnectionsSkeleton />}>
      {(webhooks) => <Webhooks webhooks={webhooks} />}
    </QueryState>
  )
}
