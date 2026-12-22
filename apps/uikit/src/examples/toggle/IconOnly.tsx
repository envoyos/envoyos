/**
 * Toggle example: icon-only toggles in each size.
 * @stability unstable
 * @since 0.0.1
 */
import { StarIcon } from "@envoyos/ui/icons"
import { Toggle, ToggleIcon } from "@envoyos/ui/toggle"

const SIZES = ["sm", "md", "lg"] as const

/**
 * Icon-only toggles in each size.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function IconOnly() {
  return (
    <div className="flex items-end justify-center gap-6">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-col items-center gap-3">
          <Toggle size={size} defaultPressed={size === "md"} aria-label="Favorite">
            <ToggleIcon>
              <StarIcon aria-hidden="true" />
            </ToggleIcon>
          </Toggle>
          <span className="font-mono text-[11px] text-fg-subtle">{size}</span>
        </div>
      ))}
    </div>
  )
}
