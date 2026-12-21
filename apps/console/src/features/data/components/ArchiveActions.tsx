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
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { useEffect, useRef, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import { hostPickupMillis, hostStatusAtom } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"

const submit = EnvoyosApiClient.mutation("installations", "submit").pipe(Atom.setIdleTTL(0))
const recoveryDescription =
  "Backups run daily at 21:00 UTC. Recovery tests check databases, permissions and files on a private copy. Your workspace stays online."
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
  const { operator, href, view, pending: loading } = useScreen()
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const command = useMutation({ atom: submit, registry: operator.runtime.registry })
  const [pending, setPending] = useState<{ readonly id: string; readonly checkedAt: number }>()
  const [error, report] = useState("")
  const receipt = host?.history.find((entry) => pending ? entry.id === pending.id : entry.action.startsWith("archive "))
  // The server clock bounds the wait for the host to record the request.
  const unacknowledged = !!pending && !receipt && !!host && host.checkedAt - pending.checkedAt >= hostPickupMillis
  const waiting = !!pending && !receipt && !unacknowledged
  const busy = waiting || (!!pending && receipt?.phase === "running") || host?.history[0]?.phase === "running"
  const refreshed = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (loading || !receipt || receipt.phase === "running" || refreshed.current === receipt.id) return
    refreshed.current = receipt.id
    setPending(undefined)
    operator.list(view).invalidate()
  }, [receipt, operator, view, loading])

  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Loading workspace recovery">
        <section className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
          <h3 className="font-medium">Workspace recovery</h3>
          <p>{recoveryDescription}</p>
          <span>Configure an off-site copy in Services</span>
          <div className="flex flex-wrap gap-2">
            {actions.filter(([step]) => step !== "replicate").map(([step, label]) => (
              <Button key={step} disabled variant={step === "now" ? "primary" : "secondary"}>{label}</Button>
            ))}
          </div>
        </section>
      </Skeleton>
    )
  }
  if (!host?.kit) return null
  const remote = host.providers?.archive
  const offline = result._tag === "Failure" || host.offline
  return (
    <section className="grid gap-3 rounded-lg border border-hairline p-4 text-sm">
      <h3 className="font-medium">Workspace recovery</h3>
      <p className="text-fg-muted">{recoveryDescription}</p>
      {remote ?
        (
          <p className="wrap-anywhere">
            Backups in <code>{remote.bucket}/{remote.prefix}</code> expire after {remote.retentionDays}{" "}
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
                  setPending({ id: "", checkedAt: host.checkedAt })
                  void command.submitExit({ payload: { action: "archive", step } }).then((exit) => {
                    if (exit._tag === "Success") {
                      setPending({ id: exit.value.id, checkedAt: host.checkedAt })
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
      {waiting && <HostRequestPolling />}
      {error && <p role="alert">{error}</p>}
      {unacknowledged && (
        <p role="alert">The host did not acknowledge this request. Check its activity before retrying.</p>
      )}
      {failureTag(command.result) === "FreshSignInRequired" &&
        <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again</a>}
      {receipt && (
        <p role="status" className="text-xs text-fg-muted">
          <span className="font-medium">{actions.find(([step]) => receipt.action === "archive " + step)?.[1]}</span>
          <time className="ml-3">{new Date(receipt.at).toLocaleString()}</time>
          <span className="block">{receipt.message}</span>
        </p>
      )}
    </section>
  )
}
