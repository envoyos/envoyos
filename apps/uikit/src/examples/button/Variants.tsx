/**
 * Button example: every variant, with the destructive ones asking first.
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
import { toast } from "@envoyos/ui/toast"

/**
 * Every variant, with the destructive ones asking first.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Variants() {
  return (
    <>
      <Button>Continue</Button>
      <Button variant="secondary">Add member</Button>
      <Button variant="soft">Edit</Button>
      <Button variant="outline">Share</Button>
      <Button variant="ghost">Cancel</Button>
      <Button variant="accent">Upgrade</Button>
      <AlertDialog>
        <AlertDialogTrigger variant="danger">Delete</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the Website project?</AlertDialogTitle>
            <AlertDialogDescription>The project, its 24 tasks and its files are gone for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => toast.success("Deleted Website")}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog>
        <AlertDialogTrigger variant="danger-soft">Clear history</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear your history?</AlertDialogTitle>
            <AlertDialogDescription>
              Recent searches and opened files are forgotten on every device.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => toast.success("Cleared your history")}>Clear history</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button variant="link">View changelog</Button>
    </>
  )
}
