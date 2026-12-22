/**
 * Marks example: every view icon with its name.
 * @stability unstable
 * @since 0.0.1
 */
import { ViewIcon, viewIcons } from "@envoyos/ui/view-icon"

/**
 * Every view icon with its name.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ViewControls() {
  return viewIcons.map((name) => (
    <div key={name} className="flex min-w-24 items-center gap-2 text-xs">
      <ViewIcon name={name} />
      {name}
    </div>
  ))
}
