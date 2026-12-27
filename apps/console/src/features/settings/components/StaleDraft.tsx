/**
 * Shown when newer settings were applied while a draft was open.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"

/**
 * Says that another change was applied and offers to keep the edited values on top of it.
 * @internal
 */
export function StaleDraft({ compare }: { compare: () => void }) {
  return (
    <Alert
      announce
      tone="warning"
      action={<Button type="button" size="sm" variant="secondary" onClick={compare}>Keep my values</Button>}
    >
      These settings changed while you were editing. Your values are still here.
    </Alert>
  )
}
