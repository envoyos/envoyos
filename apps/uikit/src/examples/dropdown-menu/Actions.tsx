/**
 * Dropdown menu example: project actions, with a pending archive and a delete that asks first.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@envoyos/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import {
  ArchiveIcon,
  CopyIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  PlusIcon,
  QrCodeIcon,
  Trash2Icon
} from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * Project actions, with a pending archive and a delete that asks first.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Actions() {
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const runAction = (value: string) => {
    if (value === "new") toast.success("Created a task in Website")
    if (value === "duplicate") toast("Duplicated Website as Website copy")
    if (value === "open") toast("Opened Website in a new tab")
    if (value === "delete") setConfirmingDelete(true)
  }

  // An onSelect that returns a Promise keeps the item pending until it settles.
  const archive = () =>
    new Promise((resolve) => setTimeout(resolve, 1500)).then(() => {
      toast("Archived Website", { action: { label: "Undo", onAction: () => toast.success("Restored Website") } })
    })

  return (
    <>
      <DropdownMenu onAction={runAction}>
        <DropdownMenuTrigger size="icon" variant="soft" aria-label="Project actions">
          <EllipsisIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem value="new" icon={<PlusIcon aria-hidden="true" />} shortcut="mod+n">
            New task
          </DropdownMenuItem>
          <DropdownMenuItem value="duplicate" icon={<CopyIcon aria-hidden="true" />} shortcut="mod+d">
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem value="open" icon={<ExternalLinkIcon aria-hidden="true" />}>
            Open in a new tab
          </DropdownMenuItem>
          <DropdownMenuItem icon={<QrCodeIcon aria-hidden="true" />} disabled>
            QR code (needs a published project)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={<ArchiveIcon aria-hidden="true" />} onSelect={archive}>
            Archive
          </DropdownMenuItem>
          <DropdownMenuItem value="delete" icon={<Trash2Icon aria-hidden="true" />} destructive>
            Delete project
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete the Website project?</AlertDialogTitle>
            <AlertDialogDescription>Its 24 tasks and every file in it are deleted for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction action={() => toast.success("Deleted Website")}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
