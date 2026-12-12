import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/tide-ui/alert-dialog"
import type { ReactNode } from "react"

/**
 * Asks before something that can't be taken back: what it is, what happens, the action in red and the way out. The
 * action's promise keeps the dialog open, its button busy, until it settles.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  icon,
  title,
  description,
  action,
  cancel = "Cancel",
  onConfirm
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly icon: ReactNode
  readonly title: string
  readonly description: ReactNode
  readonly action: string
  readonly cancel?: string
  readonly onConfirm: () => Promise<unknown>
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader icon={icon}>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={onConfirm}>{action}</AlertDialogAction>
          <AlertDialogCancel>{cancel}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
