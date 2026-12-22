/**
 * Button example: full-width buttons, a truncated long label and short labels.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"

/**
 * Full-width buttons, a truncated long label and short labels.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongLabels() {
  return (
    <div className="flex w-full max-w-[280px] flex-col gap-3">
      <Button block>Continue with email</Button>
      <Button block variant="secondary">
        <PlusIcon aria-hidden="true" />
        <span className="truncate">Invite a_very_long_email_address_that_keeps_going@example.com</span>
      </Button>
      <div className="flex gap-2">
        <Button variant="outline">OK</Button>
        <Button variant="ghost">No</Button>
      </div>
    </div>
  )
}
