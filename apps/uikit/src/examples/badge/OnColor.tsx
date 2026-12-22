/**
 * Badge example: a glass badge on a dark gradient.
 * @stability unstable
 * @since 0.0.1
 */
import { Badge } from "@envoyos/ui/badge"

/**
 * A glass badge on a dark gradient.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function OnColor() {
  return (
    <div className="flex h-24 w-64 items-start justify-end rounded-lg bg-linear-to-br from-[#343844] to-[#18191d] p-4">
      <Badge tone="glass" dot="pulse">
        Live
      </Badge>
    </div>
  )
}
