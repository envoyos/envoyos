/**
 * Check a copy chosen from disk. The password stays in this browser.
 * @stability unstable
 * @since 0.0.1
 */
import { confirmKit, downloadWindow, kitLimit, type KitRequest, prepareKit } from "@envoyos/protocol/RecoveryKit"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Effect, Option, Redacted } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { hostQuery } from "../../platform/atoms/installations.ts"
import { requestKit } from "../atoms/kit.ts"

/** @internal */
export function RecoveryKit() {
  const { operator } = useScreen()
  return operator.preview ? <p>Recovery kits require a live host.</p> : <LiveKit />
}

function LiveKit() {
  const { operator } = useScreen()
  const result = useAtomValue(hostQuery)
  const refresh = useAtomRefresh(hostQuery)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const command = useMutation({ atom: requestKit, registry: operator.runtime.registry })
  const [mode, show] = useState<"create" | "verify">()
  const [pending, wait] = useState<string>()
  const [claimed, claim] = useState<string>()
  const [working, work] = useState(false)
  const [error, report] = useState("")
  const receipt = host?.history.find((item) => item.id === pending)
  const latest = host?.history.find((item) => item.action === "kit" || item.action === "confirmKit")
  const ready = latest?.action === "kit" && latest.phase === "complete" && latest.id !== claimed &&
    Date.now() - latest.at < downloadWindow
  const waiting = pending && (!receipt || receipt.phase === "running")
  const busy = working || !!waiting || host?.history[0]?.phase === "running"
  const fresh = failureTag(command.result) === "FreshSignInRequired"

  useEffect(() => {
    const timer = setInterval(refresh, waiting ? 2000 : 30000)
    return () => clearInterval(timer)
  }, [refresh, waiting])

  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => {
      wait(undefined)
      report("Still waiting for the host. Check its activity before trying again.")
    }, 90000)
    return () => clearTimeout(timer)
  }, [waiting])

  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading recovery kit">
        <section className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
          <h3 className="font-medium">Recovery kit</h3>
          <p>
            Keep the kit away from this host and store its passphrase separately. Keep previous kits with their matching
            backups.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled variant="secondary">Create kit</Button>
            <Button disabled variant="secondary">Verify saved kit</Button>
          </div>
        </section>
      </Skeleton>
    )
  }
  if (!host?.kit) return null
  const disabled = busy || result._tag === "Failure" || Date.now() - host.at > 90000

  function submit(form: HTMLFormElement) {
    if (disabled) return
    const values = new FormData(form)
    const password = Redacted.make(String(values.get("password")))
    const file = values.get("file")
    const verifying = mode === "verify"

    if (
      !verifying && (Redacted.value(password).trim().length < 16 || Redacted.value(password) !== values.get("repeat"))
    ) {
      report("Use at least 16 characters and enter the same passphrase twice.")
      return
    }
    if (verifying && (!(file instanceof File) || file.size > kitLimit)) {
      report("Select a recovery kit up to 64 MiB.")
      return
    }

    report("")
    work(true)
    form.reset()
    const operation: Effect.Effect<typeof KitRequest.Type, unknown> = file instanceof File ?
      Effect.tryPromise(() => file.arrayBuffer()).pipe(
        Effect.flatMap((bytes) => confirmKit(new Uint8Array(bytes), password))
      ) :
      prepareKit(password)

    void Effect.runPromiseExit(operation).then((prepared) => {
      if (prepared._tag === "Failure") {
        work(false)
        report(
          verifying ? "Could not open the kit. Check the file and passphrase." : "Could not prepare the recovery key."
        )
        return
      }

      void command.submitExit({ payload: prepared.value }).then((exit) => {
        work(false)
        if (exit._tag === "Success") {
          wait(exit.value.id)
          show(undefined)
        } else report("Could not submit the request. Check the host and sign in again.")
        refresh()
      })
    })
  }

  return (
    <section className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
      <h3 className="font-medium">Recovery kit</h3>
      <p className="text-fg-muted">
        {host.kit.required ? "Save a new kit for this configuration." : "Kit saved for this configuration."}{" "}
        {host.kit.savedAt > 0 && "Last saved " + new Date(host.kit.savedAt).toLocaleString() + "."}{" "}
        Keep the kit away from this host and store its passphrase separately. Keep previous kits with their matching
        backups.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            report("")
            show("create")
          }}
        >
          Create kit
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            report("")
            show("verify")
          }}
        >
          Verify saved kit
        </Button>
        {ready && !disabled && (
          <a
            className="underline"
            href={operator.origin + "/system/application-host/kit/" + latest.id}
            onClick={() => claim(latest.id)}
          >
            Download once within 10 minutes
          </a>
        )}
      </div>
      {waiting && <p role="status">Waiting for the host…</p>}
      {latest?.action === "kit" && latest.id === claimed && (
        <p>Choose Verify saved kit to check the downloaded file.</p>
      )}
      {!mode && error && <p role="alert">{error}</p>}
      {!waiting && receipt?.phase === "failed" && <p role="alert">{receipt.message}</p>}
      {receipt?.phase === "complete" && receipt.action === "confirmKit" && <p role="status">Saved kit verified.</p>}
      <Dialog
        open={!!mode}
        onOpenChange={(open) => {
          if (!open && !working) {
            show(undefined)
            report("")
          }
        }}
      >
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              submit(event.currentTarget)
            }}
          >
            <DialogHeader>
              <DialogTitle>{mode === "create" ? "Create a recovery kit" : "Verify your saved kit"}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <div className="grid gap-3 text-sm">
                {mode === "create" ?
                  (
                    <p>
                      Choose a unique passphrase with at least 16 characters. You will need it to recover the workspace.
                      Creating a kit replaces any pending download.
                    </p>
                  ) :
                  (
                    <label className="grid gap-1">
                      Saved recovery kit
                      <Input required name="file" type="file" accept=".envoyos" />
                    </label>
                  )}
                <label className="grid gap-1">
                  Recovery passphrase
                  <Input required type="password" name="password" autoComplete="off" maxLength={512} />
                </label>
                {mode === "create" && (
                  <label className="grid gap-1">
                    Repeat passphrase
                    <Input required type="password" name="repeat" autoComplete="off" maxLength={512} />
                  </label>
                )}
                {mode === "verify" && (
                  <label className="flex items-start gap-2">
                    <Checkbox required />
                    I saved this kit outside the server and stored its passphrase separately.
                  </label>
                )}
                {fresh ?
                  (
                    <a className="underline" href={origins("app").account + "?destination=console"}>
                      Sign in again to continue
                    </a>
                  ) :
                  error && <p role="alert">{error}</p>}
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={working}
                onClick={() => {
                  show(undefined)
                  report("")
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={working} disabled={disabled}>
                {mode === "create" ? "Create kit" : "Verify kit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
