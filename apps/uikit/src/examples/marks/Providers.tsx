/**
 * Marks example: every provider mark, and the fallback for an unknown provider.
 * @stability unstable
 * @since 0.0.1
 */
import { ProviderMark, providerNames } from "@envoyos/ui/provider-mark"

/**
 * Every provider mark, and the fallback for an unknown provider.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Providers() {
  return [...providerNames, "other"].map((provider) => (
    <div key={provider} className="flex min-w-28 items-center gap-2 text-xs">
      <ProviderMark provider={provider} />
      {provider}
    </div>
  ))
}
