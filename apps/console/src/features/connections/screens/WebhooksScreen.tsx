import { ResourceList } from "../../../components/ResourceList.tsx"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { WebhookDialog } from "../components/WebhookDialog.tsx"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhooksScreen() {
  return (
    <ResourceList
      header={
        <ConnectionHeader title="Signed webhooks" label="Add webhook">
          {(close) => <WebhookDialog close={close} />}
        </ConnectionHeader>
      }
    />
  )
}
