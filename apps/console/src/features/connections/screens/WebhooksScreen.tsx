/**
 * Signed webhooks, with the open webhook beside the list.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { webhooksAtom } from "../atoms/webhooks.ts"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { WebhookDialog } from "../components/WebhookDialog.tsx"
import { webhookList } from "../model/listings.ts"
import type { Webhook } from "../model/webhook.ts"

function Webhooks({ webhooks }: { webhooks: ReadonlyArray<Webhook> }) {
  const { webhookId } = useParams({ strict: false })

  return (
    <ResourceList
      listing={webhookList}
      header={
        <ConnectionHeader title="Signed webhooks" label="Add webhook">
          {(close) => <WebhookDialog close={close} />}
        </ConnectionHeader>
      }
      rows={webhooks}
      selected={webhooks.find(({ id }) => id === webhookId)}
    />
  )
}

/**
 * List the owner's webhooks. The open webhook's route renders its controls.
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
