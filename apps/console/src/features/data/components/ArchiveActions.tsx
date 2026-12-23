/**
 * Follow host receipts after navigation or refresh. Backup data stays on the host.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useRef, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { hostPickupMillis, hostStatusAtom } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { archiveRequest } from "../atoms/archive.ts"
import { recoveryStatusAtom } from "../atoms/recovery.ts"

const recoveryTests =
  "Recovery tests check databases, permissions and files on a private copy. Your workspace stays online."
const actions = [
  ["now", "Back up now"],
  ["drill", "Test recovery"],
  ["check", "Check archive"],
  ["replicate", "Retry off-site copy"]
] as const

/**
 * Back up, test recovery, check the archive or retry the off-site copy.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ArchiveActions() {
  const { href } = useScreen()
  const format = useFormat()
  const result = useAtomValue(hostStatusAtom)
  const refreshHost = useAtomRefresh(hostStatusAtom)
  const refreshReports = useAtomRefresh(recoveryStatusAtom)
  const next = Option.getOrUndefined(AsyncResult.value(useAtomValue(recoveryStatusAtom)))?.external_core_next_backup_ms
  const recoveryDescription =
    (next ? "Backups run daily. The next starts " + format.dateTime(next) + ". " : "Backups run daily. ") +
    recoveryTests
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const request = useWrite(archiveRequest)
  const [pending, setPending] = useState<{ readonly id: string; readonly checkedAt: number }>()
  const receipt = host?.history.find((entry) => pending ? entry.id === pending.id : entry.action.startsWith("archive "))
  // The server clock bounds the wait for the host to record the request.
  const unacknowledged = !!pending && !receipt && !!host && host.checkedAt - pending.checkedAt >= hostPickupMillis
  const waiting = !!pending && !receipt && !unacknowledged
  const busy = waiting || (!!pending && receipt?.phase === "running") || host?.history[0]?.phase === "running"
  const refreshed = useRef<string | undefined>(undefined)

  // A finished host step writes new backup readings, so read them once per receipt.
  useEffect(() => {
    if (!receipt || receipt.phase === "running" || refreshed.current === receipt.id) return

    refreshed.current = receipt.id
    setPending(undefined)
    refreshReports()
  }, [receipt, refreshReports])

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
  if (!host) {
    return (
      <section role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-hairline p-4 text-sm">
        <span className="mr-auto">Couldn’t reach the host, so backups can’t start from here.</span>
        <Button size="sm" variant="secondary" onClick={refreshHost}>Try again</Button>
      </section>
    )
  }
  if (!host.kit) {
    return (
      <p className="rounded-lg border border-hairline p-4 text-sm text-fg-muted">
        This host doesn’t run the backup service, so Console can’t start backups or recovery tests.
      </p>
    )
  }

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
                  setPending({ id: "", checkedAt: host.checkedAt })
                  void request.submit(step).then((exit) => {
                    setPending(Exit.isSuccess(exit) ? { id: exit.value.id, checkedAt: host.checkedAt } : undefined)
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
      {request.failure && (
        <p role="alert">
          {failureMessage(request.result) ?? "Could not start the operation. Check the host and your sign-in."}
        </p>
      )}
      {unacknowledged && (
        <p role="alert">The host did not acknowledge this request. Check its activity before retrying.</p>
      )}
      {request.failure?._tag === "FreshSignInRequired" &&
        <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again</a>}
      {receipt && (
        <div
          role={receipt.phase === "failed" ? "alert" : "status"}
          className="grid gap-1 text-xs text-fg-muted"
        >
          <p className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-fg">
              {actions.find(([step]) => receipt.action === "archive " + step)?.[1] ?? "Backup"}
            </span>
            <StatusValue name={receipt.phase === "complete" ? "Completed" : receipt.phase} />
            <time dateTime={new Date(receipt.at).toISOString()}>{format.when(receipt.at, Date.now())}</time>
          </p>
          <p className={receipt.phase === "failed" ? "text-danger-fg" : undefined}>{receipt.message}</p>
        </div>
      )}
      <p className="text-xs text-fg-muted">
        To roll back one app, open it in <a className="underline" href={href("applications")}>Applications</a>{" "}
        and restore one of its recovery points.
      </p>
    </section>
  )
}
