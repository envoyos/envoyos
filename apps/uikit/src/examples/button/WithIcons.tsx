/**
 * Button example: buttons with a leading icon, a trailing icon or only an icon.
 * @stability unstable
 * @since 0.0.1
 */
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@envoyos/ui/alert-dialog"
import { Button } from "@envoyos/ui/button"
import { ArrowRightIcon, PlusIcon, SendIcon, Trash2Icon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * Buttons with a leading icon, a trailing icon or only an icon.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithIcons() {
  return (
    <>
      <Button variant="secondary">
        <PlusIcon aria-hidden="true" />
        New project
      </Button>
      <Button>
        Continue
        <ArrowRightIcon aria-hidden="true" />
      </Button>
      <Button size="icon" variant="soft" aria-label="Send">
        <SendIcon aria-hidden="true" />
      </Button>
      <AlertDialog>
        <AlertDialogTrigger variant="danger-soft" size="icon" aria-label="Delete task">
          <Trash2Icon aria-hidden="true" />
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>Its comments and attachments are deleted with it.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => toast.success("Deleted the task")}>Delete task</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
