/**
 * Meter example: meters without a visible label or value, named with aria-label.
 * @stability unstable
 * @since 0.0.1
 */
import { Meter } from "@envoyos/ui/meter"

/**
 * Meters without a visible label or value, named with aria-label.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Bare() {
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-6">
      <Meter value={62} showValue={false} aria-label="Memory usage" />
      <Meter value={12} max={14} showValue={false} aria-label="Days of logs kept" />
    </div>
  )
}
