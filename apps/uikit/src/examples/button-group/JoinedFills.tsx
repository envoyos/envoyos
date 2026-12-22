/**
 * Button group example: buttons that share a fill, with and without separators.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ButtonGroup, ButtonGroupSeparator } from "@envoyos/ui/button-group"
import { toast } from "@envoyos/ui/toast"

/**
 * Buttons that share a fill, with and without separators.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function JoinedFills() {
  const copyLink = () => {
    navigator.clipboard.writeText("https://app.example.com/p/website").then(
      () => toast.success("Copied the project link"),
      () => toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
    )
  }

  return (
    <>
      <ButtonGroup aria-label="Conversation actions">
        <Button onClick={() => toast("Archived 3 conversations")}>Archive</Button>
        <Button onClick={() => toast.warning("Reported 3 conversations as spam")}>Report</Button>
        <Button onClick={() => toast("Snoozed 3 conversations until tomorrow")}>Snooze</Button>
      </ButtonGroup>
      <ButtonGroup aria-label="Clipboard">
        <Button variant="secondary" onClick={copyLink}>
          Copy
        </Button>
        <ButtonGroupSeparator />
        <Button variant="secondary" disabled>
          Paste
        </Button>
      </ButtonGroup>
    </>
  )
}
