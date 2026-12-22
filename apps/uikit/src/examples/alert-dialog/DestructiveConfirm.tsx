/**
 * Alert dialog example: a project card that asks before it pauses or deletes the project.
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
  AlertDialogTitle,
  AlertDialogTrigger
} from "@envoyos/ui/alert-dialog"
import { Badge } from "@envoyos/ui/badge"
import { Button } from "@envoyos/ui/button"
import { FolderIcon, PauseIcon, PlayIcon, RotateCcwIcon, Trash2Icon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

/**
 * A project card that asks before it pauses or deletes the project.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function DestructiveConfirm() {
  const [deleted, setDeleted] = useState(false)
  const [paused, setPaused] = useState(false)

  const remove = () => {
    setDeleted(true)
    toast("Billing deleted", { action: { label: "Undo", onAction: () => setDeleted(false) } })
  }

  const pause = () => {
    setPaused(true)
    toast.info("Billing paused", { description: "Invoices keep going out." })
  }

  const resume = () => {
    setPaused(false)
    toast.success("Billing resumed")
  }

  if (deleted) {
    return (
      <div className="flex w-full max-w-[440px] items-center justify-between gap-3 rounded-xl bg-bg-2 px-4 py-3 text-fg-muted shadow-hairline">
        Billing was deleted.
        <Button variant="ghost" onClick={() => setDeleted(false)}>
          <RotateCcwIcon aria-hidden="true" />
          Restore
        </Button>
      </div>
    )
  }

  return (
    <div className="flex w-full max-w-[440px] flex-wrap items-center gap-3 rounded-xl bg-bg p-4 shadow-hairline">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-field text-icon-strong">
        <FolderIcon aria-hidden="true" className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">Billing</span>
        <span className="text-sm text-fg-muted">Invoices and payouts, 6 members</span>
      </div>
      <Badge tone={paused ? "paused" : "live"} dot>
        {paused ? "Paused" : "Live"}
      </Badge>
      <div className="flex w-full justify-end gap-2">
        {paused ?
          (
            <Button variant="secondary" onClick={resume}>
              <PlayIcon aria-hidden="true" />
              Resume
            </Button>
          ) :
          (
            <AlertDialog>
              <AlertDialogTrigger variant="secondary">
                <PauseIcon aria-hidden="true" />
                Pause
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader tone="warning" icon={<PauseIcon aria-hidden="true" />}>
                  <AlertDialogTitle>Pause the Billing project?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Invoices keep going out. You can resume any time.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction variant="primary" action={pause}>Pause</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        <AlertDialog>
          <AlertDialogTrigger>
            <Trash2Icon aria-hidden="true" />
            Delete
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader icon={<Trash2Icon aria-hidden="true" />}>
              <AlertDialogTitle>Delete this project?</AlertDialogTitle>
              <AlertDialogDescription>
                Billing and its 48 tasks are gone for good.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction action={remove}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
