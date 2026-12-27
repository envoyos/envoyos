/**
 * The address another service calls to reach an incoming webhook.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { CopyButton } from "@envoyos/ui/copy-button"

/**
 * The full address with a copy button.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WebhookAddress({ provider, id }: { provider: string; id: string }) {
  const address = origins("app").api + "/webhooks/" + provider + "/" + id

  return (
    <span className="flex w-full min-w-0 items-center gap-2 rounded-lg bg-field py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 truncate text-xs select-all" title={address}>{address}</code>
      <CopyButton type="button" size="sm" value={address} label="Copy" />
    </span>
  )
}
