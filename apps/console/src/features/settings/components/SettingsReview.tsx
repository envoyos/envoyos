/**
 * What a settings change will do, shown before the host applies it.
 * @stability unstable
 * @since 0.0.1
 */
import type { ConfigurationEdit, ConfigurationPlan, HostProviders } from "@envoyos/protocol/HostProviders"
import { origins } from "@envoyos/react/Branding"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { SkeletonBox } from "@envoyos/ui/skeleton"

type Edit = typeof ConfigurationEdit.Type
type Plan = typeof ConfigurationPlan.Type

/**
 * An edit under review. The host has not answered while `proposal` is missing.
 * @internal
 */
export type Reviewing = { readonly edit: Edit; readonly operation: string; readonly proposal?: Plan }

function headingOf(edit: Edit) {
  if (edit.action === "rollback") return "Undo the last change?"
  if (edit.action === "reconcile") return "Restore the saved settings?"

  return edit.action === "provider" && edit.mode === "test" ? "Test this connection?" : "Apply these changes?"
}

function Changes({ edit, proposal, status }: { edit: Edit; proposal: Plan; status: typeof HostProviders.Type }) {
  const last = status.history?.[0]
  const changes = edit.action === "rollback" && last
    ? last.changes.map((change) => "Undo: " + change)
    : proposal.changes

  return (
    <ul className="divide-y divide-divider rounded-lg bg-field px-3 shadow-hairline">
      {changes.map((change) => <li key={change} className="py-2 wrap-anywhere">{change}</li>)}
    </ul>
  )
}

/**
 * Lists the changes, says whether the server restarts and applies them on confirmation.
 * @internal
 */
export function SettingsReview({ reviewing, status, busy, disabled, offline, verify, error, close, retry, confirm }: {
  reviewing: Reviewing
  status: typeof HostProviders.Type
  busy: boolean
  disabled: boolean
  offline: boolean
  /** The server wants a recent sign-in before it accepts the change. */
  verify: boolean
  error: string
  close: () => void
  retry: () => void
  confirm: () => void
}) {
  const { edit, proposal } = reviewing
  const changed = edit.revision !== status.revision

  const action = () => {
    if (changed && edit.action === "runtime") return <Button onClick={close}>Back to my changes</Button>
    if (!busy && (!proposal || changed)) {
      return <Button disabled={disabled || (changed && edit.action === "rollback")} onClick={retry}>Check again</Button>
    }

    return (
      <Button loading={busy && !!proposal} disabled={disabled || !proposal} onClick={confirm}>
        {proposal?.restart
          ? "Restart and apply"
          : proposal && proposal.revision === status.revision
          ? "Test connection"
          : "Apply changes"}
      </Button>
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="sm:w-[440px]" showClose={!busy}>
        <DialogHeader>
          <DialogTitle>{headingOf(edit)}</DialogTitle>
          <DialogDescription>
            {!proposal
              ? "Checking what this changes."
              : proposal.restart
              ? "The server restarts. Apps may not answer for a moment."
              : "No restart needed."}
            {proposal?.edge && " Web addresses reconnect."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-3 text-[13px]">
          {proposal && <Changes edit={edit} proposal={proposal} status={status} />}
          {busy && !proposal && (
            <div role="status" aria-label="Checking the change">
              <SkeletonBox width="100%" height={36} radius={10} />
            </div>
          )}
          {busy && proposal && <p role="status" className="sr-only">Applying settings</p>}
          {verify && (
            <p role="alert">
              <a
                className="underline"
                href={origins("app").account + "?destination=console"}
                target="_blank"
                rel="noreferrer"
              >
                Sign in again
              </a>{" "}
              in another tab, then retry.
            </p>
          )}
          {error && <Alert announce tone="danger">{error}</Alert>}
          {offline && <Alert announce tone="warning">The server is not answering. Wait for it to reconnect.</Alert>}
          {changed && (
            <Alert announce tone="warning">Other settings were applied meanwhile. Check your change again.</Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
          {action()}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
