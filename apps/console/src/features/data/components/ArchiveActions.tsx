/**
 * Follow host receipts after navigation or refresh. Backup data stays on the host.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useEffect, useRef, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { hostQuery } from "../../platform/atoms/installations.ts"

const submit = EnvoyosApiClient.mutation("installations", "submit").pipe(Atom.setIdleTTL(0))
const actions = [
  ["now", "Back up now"],
  ["drill", "Test recovery"],
  ["check", "Check archive"],
  ["replicate", "Retry off-site copy"]
] as const

/** @internal */
export function ArchiveActions() {
  const { operator } = useScreen()
  return operator.preview ? null : <LiveActions />
}

function LiveActions() {
  const { operator, href, view } = useScreen()
  const result = useAtomValue(hostQuery)
  const refresh = useAtomRefresh(hostQuery)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const command = useMutation({ atom: submit, registry: operator.runtime.registry })
  const [pending, setPending] = useState<string>()
  const [error, report] = useState("")
  const receipt = host?.history.find((entry) => pending ? entry.id === pending : entry.action.startsWith("archive "))
  const busy = !!pending || host?.history[0]?.phase === "running"
  const refreshed = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!receipt || receipt.phase === "running" || refreshed.current === receipt.id) return
    refreshed.current = receipt.id
    setPending(undefined)
    operator.list(view).invalidate()
  }, [receipt, operator, view])

  useEffect(() => {
    if (!busy) return
    const timer = setInterval(refresh, 2500)
    return () => clearInterval(timer)
  }, [busy, refresh])

  useEffect(() => {
    if (!pending || receipt) return
    const timer = setTimeout(() => {
      report("The host did not acknowledge this request. Check its activity before retrying.")
      setPending(undefined)
    }, 90000)
    return () => clearTimeout(timer)
  }, [pending, receipt])

  if (!host?.kit) return null
  const remote = host.providers?.archive
  const offline = result._tag === "Failure" || Date.now() - host.at > 90000
  return (
    <section className="grid gap-3 rounded-xl border p-4 text-sm">
      <h3 className="font-medium">Workspace recovery</h3>
      <p className="text-fg-muted">
        Daily at 21:00 UTC. A recovery test restores a private copy and checks databases, permissions and files. The
        live workspace stays online.
      </p>
      {remote ?
        (
          <p className="wrap-anywhere">
            Off-site destination · {remote.bucket}/{remote.prefix} · {remote.retentionDays}{" "}
            days. The two newest copies stay available.
          </p>
        ) :
        <a className="underline" href={href("services")}>Configure an off-site copy in Services</a>}
      <div className="flex flex-wrap gap-2">
        {actions.map(([step, label]) =>
          step === "replicate" && !remote ?
            null :
            (
              <Button
                key={step}
                variant={step === "now" ? "primary" : "secondary"}
                disabled={offline || busy}
                onClick={() => {
                  report("")
                  setPending("submitting")
                  void command.submitExit({ payload: { action: "archive", step } }).then((exit) => {
                    if (exit._tag === "Success") {
                      setPending(exit.value.id)
                    } else {
                      setPending(undefined)
                      report("Could not start the operation. Check the host and your sign-in.")
                    }
                    refresh()
                  })
                }}
              >
                {label}
              </Button>
            )
        )}
      </div>
      {offline && <p role="alert">The host is offline. Check the last successful backup below.</p>}
      {error && <p role="alert">{error}</p>}
      {failureTag(command.result) === "FreshSignInRequired" &&
        <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again</a>}
      {receipt && (
        <p role="status" className="text-xs text-fg-muted">
          {actions.find(([step]) => receipt.action === "archive " + step)?.[1]} ·{" "}
          {new Date(receipt.at).toLocaleString()} · {receipt.message}
        </p>
      )}
    </section>
  )
}
