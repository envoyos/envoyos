/**
 * Button group example: a deploy button with a menu of other deploy actions.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ButtonGroup } from "@envoyos/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { ChevronDownIcon, EyeIcon, RocketIcon, UndoIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * A deploy button with a menu of other deploy actions.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function DeployButton() {
  const deploy = () =>
    new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
      toast.success("Deployed to production", { description: "main at 4f2a9c1, live in 38s" })
    })

  const runAction = (value: string) => {
    if (value === "preview") toast("Preview deployment started", { description: "feat/header at 4f2a9c1" })
    if (value === "promote") toast.success("Promoted the preview to production")
    if (value === "rollback") toast.warning("Rolled back to the deployment from yesterday")
  }

  return (
    <ButtonGroup aria-label="Deploy">
      <Button variant="accent" onClick={deploy} pendingAnnouncement="Deploying">
        Deploy
      </Button>
      <DropdownMenu onAction={runAction}>
        <DropdownMenuTrigger variant="accent" size="icon" aria-label="More deploy options">
          <ChevronDownIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem value="preview" icon={<EyeIcon aria-hidden="true" />}>
            Deploy a preview
          </DropdownMenuItem>
          <DropdownMenuItem value="promote" icon={<RocketIcon aria-hidden="true" />}>
            Promote to production
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem value="rollback" icon={<UndoIcon aria-hidden="true" />}>
            Roll back
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  )
}
