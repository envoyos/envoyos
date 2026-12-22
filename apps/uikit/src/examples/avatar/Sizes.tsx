/**
 * Avatar example: the five avatar sizes.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"

const SIZES = ["xs", "sm", "md", "lg", "xl"] as const

/**
 * The five avatar sizes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sizes() {
  return SIZES.map((size) => (
    <figure key={size} className="m-0 flex flex-col items-center gap-3">
      <div className="flex min-h-16 items-center">
        <Avatar name="Ana Silva" size={size} />
      </div>
      <figcaption className="font-mono text-[11px] text-fg-subtle">{size}</figcaption>
    </figure>
  ))
}
