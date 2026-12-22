/**
 * Button group example: file actions joined into one control.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ButtonGroup, ButtonGroupSeparator } from "@envoyos/ui/button-group"
import { CopyIcon, ExternalLinkIcon, PencilIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const PATH = "src/components/header.tsx"

/**
 * File actions joined into one control.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  const copyPath = () => {
    navigator.clipboard.writeText(PATH).then(
      () => toast.success("Copied the file path"),
      () => toast.error("Couldn’t copy", { description: "Allow clipboard access and try again." })
    )
  }

  return (
    <ButtonGroup aria-label="File">
      <Button variant="secondary" onClick={copyPath}>
        <CopyIcon aria-hidden="true" />
        Copy path
      </Button>
      <ButtonGroupSeparator />
      <Button variant="secondary" onClick={() => toast("Opened header.tsx in the editor")}>
        <PencilIcon aria-hidden="true" />
        Edit
      </Button>
      <ButtonGroupSeparator />
      <Button variant="secondary" onClick={() => toast("Opened header.tsx in a new tab")}>
        <ExternalLinkIcon aria-hidden="true" />
        Open
      </Button>
    </ButtonGroup>
  )
}
