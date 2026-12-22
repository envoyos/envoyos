/**
 * Toast example: several toasts in a row stack, and the Toaster shows at most three at once.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { UsersIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const JOINED = ["Hana Kim", "Rafael Costa", "Sofia Lindqvist"]

/**
 * Several toasts in a row stack, and the Toaster shows at most three at once.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Stacking() {
  const burst = () => {
    JOINED.forEach((name, index) => {
      setTimeout(() => toast(`${name} joined the workspace`), index * 250)
    })
    setTimeout(() => toast.success(`${JOINED.length} new members`), JOINED.length * 250)
  }

  return (
    <Button variant="secondary" onClick={burst}>
      <UsersIcon aria-hidden="true" />
      Three joins in a row
    </Button>
  )
}
