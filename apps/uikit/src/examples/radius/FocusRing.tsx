/**
 * Radius example: the kit's focus ring on a button and a field, shown only for keyboard focus.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"

/**
 * The kit's focus ring on a button and a field, shown only for keyboard focus.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function FocusRing() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button>Save changes</Button>
      <Input aria-label="Email" defaultValue="ana@example.com" className="w-64" />
      {/* Your own controls get the same ring from the focus-ring utility. */}
      <button type="button" className="rounded-md px-3 py-1.5 text-sm font-medium hover:bg-hover focus-ring">
        Custom control
      </button>
    </div>
  )
}
