/**
 * Local service identity for account and access choices.
 * @stability unstable
 * @since 0.0.1
 */
import { GlobeIcon, LayoutGridIcon, MailIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"

/**
 * The icon for an account's provider.
 * @internal
 */
export function AccountMark({ provider }: { provider: string }) {
  if (provider === "openapi") return <GlobeIcon size={16} />
  if (provider === "workspace") return <LayoutGridIcon size={16} />
  if (provider === "resend") return <MailIcon size={16} />

  return (
    <span className="inline-flex shrink-0 [&>*]:size-4">
      <ProviderMark provider={provider} />
    </span>
  )
}
