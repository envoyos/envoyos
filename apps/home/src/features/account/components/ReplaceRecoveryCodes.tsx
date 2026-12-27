/**
 * The confirmation before an owner replaces their recovery codes.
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
import { KeyRound } from "@envoyos/ui/icons"

/** @internal */
export function ReplaceRecoveryCodes({ onReplace }: { onReplace: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger variant="secondary" size="sm" aria-label="Replace recovery codes">Replace</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader icon={<KeyRound />}>
          <AlertDialogTitle>Replace recovery codes?</AlertDialogTitle>
          <AlertDialogDescription>
            Your existing codes will stop working. Save the new codes before you leave.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onReplace}>Replace codes</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
