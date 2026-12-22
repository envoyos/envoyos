/**
 * Spinner example: spinners at common sizes, labeled in pixels.
 * @stability unstable
 * @since 0.0.1
 */
import { Spinner } from "@envoyos/ui/spinner"

const SIZES = [12, 16, 22, 32] as const

/**
 * Spinners at common sizes, labeled in pixels.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return SIZES.map((size) => (
    <div key={size} className="flex flex-col items-center gap-3">
      <div className="flex min-h-12 items-center justify-center">
        <Spinner size={size} />
      </div>
      <span className="font-mono text-[11px] text-fg-subtle">{size}px</span>
    </div>
  ))
}
