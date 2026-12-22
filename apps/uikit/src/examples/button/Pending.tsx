/**
 * Button example: buttons pending on a Promise, and buttons loading from state.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { SendIcon } from "@envoyos/ui/icons"

/**
 * Buttons pending on a Promise, and buttons loading from state.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Pending() {
  // A press that returns a Promise keeps the button pending until it settles.
  const wait = () => new Promise((resolve) => setTimeout(resolve, 1800))

  return (
    <>
      <Button onClick={wait} pendingAnnouncement="Deploying">
        Deploy
      </Button>
      <Button variant="secondary" onClick={wait} pendingAnnouncement="Saving">
        Save changes
      </Button>
      <Button variant="outline" loading>
        Loading
      </Button>
      <Button variant="accent" loading>
        Upgrading
      </Button>
      <Button variant="danger" loading>
        Deleting
      </Button>
      <Button size="icon" variant="soft" loading aria-label="Sending">
        <SendIcon aria-hidden="true" />
      </Button>
    </>
  )
}
