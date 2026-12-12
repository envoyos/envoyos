/**
 * Readable async states for operator screens.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "skullet/react"
import { TextMorph } from "torph/react"

/**
 * Preserve a textual loading state for assistive technology.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Status({ value }: { value: string }) {
  return (
    <div role="status">
      {value === "Loading" && <SkeletonBox width="100%" height={16} />}
      {matchMedia("(prefers-reduced-motion: reduce)").matches ? value : <TextMorph>{value}</TextMorph>}
    </div>
  )
}
