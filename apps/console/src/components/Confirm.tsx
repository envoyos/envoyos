/**
 * The confirmation dialog every record action shows before it writes.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@envoyos/ui/dialog"
import type { ReactNode } from "react"

/**
 * Name the action and its target, then write on confirm. The dialog holds no state: the caller passes the write's
 * `pending` and `failure`, so a feature binds one `useWrite` entry to it. Closing is blocked while the write runs.
 *
 * ```tsx
 * function RetryRun({ run, close }: { run: Run; close: () => void }) {
 *   const retry = useWrite(retryRun(run.id))
 *   return (
 *     <Confirm
 *       title="Retry run?"
 *       action={runActions.retry.label}
 *       danger={runActions.retry.danger}
 *       pending={retry.pending}
 *       failure={retry.failure && failureMessage(retry.result)}
 *       onCancel={close}
 *       onConfirm={() => retry.submit({ generation: run.generation }).then((exit) => Exit.isSuccess(exit) && close())}
 *     >
 *       <p>{run.name}</p>
 *     </Confirm>
 *   )
 * }
 * ```
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Confirm({ title, action, danger, pending, disabled, failure, onConfirm, onCancel, children }: {
  title: string
  action: string
  danger: boolean
  pending: boolean
  disabled?: boolean
  failure?: string | undefined
  onConfirm: () => void
  onCancel: () => void
  children?: ReactNode
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel()
      }}
    >
      <DialogContent showClose={false} morph={false} className="w-[min(480px,calc(100%-2rem))]">
        <form
          noValidate
          className="overflow-y-auto overscroll-contain p-5 text-left [&_p]:my-2 [&_p]:text-fg-muted [&_p]:wrap-anywhere [&_label]:grid [&_label]:gap-1.5 [&_label]:mt-3 [&_footer]:flex [&_footer]:justify-end [&_footer]:gap-2 [&_footer]:mt-5"
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm()
          }}
        >
          <DialogTitle className="text-[15px] font-semibold">{title}</DialogTitle>
          {children}
          {failure && <p role="alert">{failure}</p>}
          <footer>
            <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>Cancel</Button>
            <Button
              type="submit"
              variant={danger ? "danger" : "primary"}
              loading={pending}
              disabled={disabled || pending}
            >
              {action}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  )
}
