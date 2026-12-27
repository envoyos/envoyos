/**
 * Show which provider an account belongs to.
 * @stability unstable
 * @since 0.0.1
 */
import { GlobeIcon, LayoutGridIcon, MailIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"

const icons = new Map([["openapi", GlobeIcon], ["workspace", LayoutGridIcon], ["resend", MailIcon]])

/**
 * The icon for an account's provider, at 16 pixels, or 20 when `large`.
 * @internal
 */
export function AccountMark({ provider, large = false }: { provider: string; large?: boolean }) {
  const Icon = icons.get(provider)
  if (Icon) return <Icon aria-hidden="true" size={large ? 20 : 16} className="shrink-0" />

  return (
    <span className={"inline-flex shrink-0 " + (large ? "[&>*]:size-5" : "[&>*]:size-4")}>
      <ProviderMark provider={provider} />
    </span>
  )
}
