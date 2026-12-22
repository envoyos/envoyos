/**
 * Button group example: a spaced group of a cancel and a save button.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ButtonGroup } from "@envoyos/ui/button-group"
import { toast } from "@envoyos/ui/toast"

/**
 * A spaced group of a cancel and a save button.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Spaced() {
  const save = () =>
    new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
      toast.success("Settings saved")
    })

  return (
    <ButtonGroup attached={false} aria-label="Confirm">
      <Button variant="ghost" onClick={() => toast("Discarded your changes")}>
        Cancel
      </Button>
      <Button onClick={save} pendingAnnouncement="Saving">
        Save
      </Button>
    </ButtonGroup>
  )
}
