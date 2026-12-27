/**
 * A short settings form in a dialog.
 * @stability unstable
 * @since 0.0.1
 */
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import type { ReactNode } from "react"

/**
 * Holds the fields between a title and the save button, and stays open while saving.
 * @internal
 */
export function FormDialog({ title, description, action, pending, failure, submit, close, children }: {
  title: string
  description: string
  action: string
  pending: boolean
  /** Why the last attempt failed. */
  failure: ReactNode
  submit: () => void
  close: () => void
  children?: ReactNode
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent className="whitespace-normal sm:w-[440px]" showClose={!pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            {children}
            {failure && <Alert announce tone="danger">{failure}</Alert>}
          </DialogBody>
          <DialogFooter>
            <DialogClose size="md" disabled={pending}>Cancel</DialogClose>
            <Button type="submit" loading={pending} disabled={pending}>{action}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A switch with its label on the left, for one yes or no choice in a form.
 * @internal
 */
export function SwitchLine({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex min-h-7 items-center justify-between gap-4">{label}{children}</label>
}
