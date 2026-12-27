/**
 * A name with its AI provider's logo in front.
 * @stability unstable
 * @since 0.0.1
 */
import { ProviderMark } from "@envoyos/ui/provider-mark"
import type { ReactNode } from "react"

/**
 * Draws the provider's logo before `children`, which can truncate.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderName({ provider, children }: { provider: string; children: ReactNode }) {
  return (
    <span className="flex min-w-0 max-w-80 items-center gap-2">
      <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center [&>*]:size-4">
        <ProviderMark provider={provider} />
      </span>
      {typeof children === "string" ? <span className="truncate" title={children}>{children}</span> : children}
    </span>
  )
}
