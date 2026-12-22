/**
 * Illustrations example: a drawing over a short confirmation, without the empty state's frame.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationVerified } from "@envoyos/ui/illustrations/identity"

/**
 * A drawing over a short confirmation, without the empty state's frame.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Compact() {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <IllustrationVerified className="mb-2" />
      <h3 className="text-[15px] font-medium">Verified</h3>
      <p className="max-w-72 text-[13px] text-fg-muted">This device is ready to use.</p>
    </div>
  )
}
