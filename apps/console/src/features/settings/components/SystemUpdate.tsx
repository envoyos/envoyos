/**
 * The EnvoyOS version that runs, and the newer one when there is one.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation, ReleaseAction } from "@envoyos/protocol/Installation"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { origins } from "@envoyos/react/Branding"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { installationAtom, requestRelease } from "../atoms/installation.ts"
import { SystemRollbackDialog, SystemUpdateDialog } from "./SystemUpdateDialog.tsx"

type Status = typeof Installation.Type

/**
 * The version row with one button: update, or look for an update. `check` also looks for app updates.
 * @internal
 */
export function SystemUpdate({ status, check }: { status: Status; check: () => void }) {
  const { notify } = useScreen()
  const format = useFormat()
  const loading = useAtomValue(installationAtom).waiting
  const { submit, result, pending: sending, reset } = useWrite(requestRelease)
  const [open, show] = useState<"update" | "rollback">()

  const { available, approval, version, pending, checkedAt, scheduled, rollback } = status
  const busy = loading || sending || pending
  const back = rollback?.compatible && !scheduled ? rollback : undefined

  const close = () => {
    show(undefined)
    reset()
  }
  const send = (change: typeof ReleaseAction.Type) =>
    void submit(change).then((exit) => {
      if (exit._tag !== "Success") return

      notify(change.action === "check" ? "Looking for updates" : "Sent to your server")
      close()
    })
  const look = () => {
    send({ action: "check" })
    check()
  }

  const failed = result._tag === "Failure" && !sending
  const failure = !failed ?
    undefined :
    failureTag(result) === "FreshSignInRequired" ?
    (
      <a className="underline" href={origins("app").account + "?destination=console"}>
        Sign in again to continue
      </a>
    ) :
    failureMessage(result) ?? "Couldn’t send this to your server. Reload the page, then try again."
  const dialog = { status, pending: sending, failure, send, close }

  const state = available
    ? available + " is ready. You have " + version + "."
    : "Version " + version + ". " +
      (checkedAt ? "Up to date, checked " + format.when(checkedAt, Date.now()) + "." : "Not checked yet.")

  return (
    <>
      <SettingsRow
        className="flex-nowrap"
        icon={<IdentityMark app="home" size={20} />}
        title="EnvoyOS"
        hint={state + (status.channel === "stable" ? "" : " Follows beta releases.") +
          (status.mode === "auto" ? " Updates by itself." : "")}
      >
        {available && approval && !scheduled
          ? <Button disabled={busy} onClick={() => show("update")}>Update</Button>
          : <Button variant="secondary" loading={sending} disabled={busy} onClick={look}>Check now</Button>}
        <RowMenu label="EnvoyOS">
          {available && <DropdownMenuItem disabled={busy} onSelect={look}>Check for updates</DropdownMenuItem>}
          <DropdownMenuItem disabled={busy || !back} onSelect={() => show("rollback")}>
            {rollback ? "Go back to " + rollback.version : "No version to go back to"}
          </DropdownMenuItem>
        </RowMenu>
      </SettingsRow>
      {(pending || scheduled || status.result || (failed && !open)) && (
        <div className="grid gap-2 p-3">
          {pending && <Alert announce tone="info">{status.progress ?? "Waiting for your server…"}</Alert>}
          {scheduled && (
            <Alert
              tone={scheduled.paused ? "warning" : "info"}
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => send({ action: "cancel", version: scheduled.version })}
                >
                  Cancel
                </Button>
              }
            >
              {scheduled.version} {scheduled.paused ? "is on hold. It was planned for" : "installs at"}{" "}
              {format.clock(scheduled.hour * 60)}, {scheduled.zone.replaceAll("_", " ")}.
            </Alert>
          )}
          {!pending && status.result && <p role="status" className="px-1 text-xs text-fg-muted">{status.result}</p>}
          {failed && !open && <Alert announce tone="danger">{failure}</Alert>}
        </div>
      )}
      {available && status.notes && (
        <Disclosure label={"What’s new in " + available} className="px-4 py-2">
          <p className="pb-2 text-[13px] leading-5 whitespace-pre-line text-fg-muted wrap-anywhere">{status.notes}</p>
        </Disclosure>
      )}
      {open === "update" && available && approval && (
        <SystemUpdateDialog {...dialog} available={available} approval={approval} />
      )}
      {open === "rollback" && back && <SystemRollbackDialog {...dialog} rollback={back} />}
    </>
  )
}
