/**
 * Whether the workspace is backed up, and the controls that back it up, test it and copy it off-site. Progress follows
 * the host's receipts, so it survives navigation and refresh.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus } from "@envoyos/protocol/Agent"
import { origins } from "@envoyos/react/Branding"
import { useAtomRefresh } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import {
  CircleAlertIcon,
  CloudUpload,
  EllipsisIcon,
  FileCheckIcon,
  RotateCcwIcon,
  ShieldCheckIcon
} from "@envoyos/ui/icons"
import { Exit } from "effect"
import { useEffect, useRef, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { hostPickupMillis } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { archiveRequest } from "../atoms/archive.ts"
import { recoveryStatusAtom } from "../atoms/recovery.ts"
import type { BackupHealth } from "../model/backupReports.ts"
import { whenPhrase } from "../model/whenPhrase.ts"

/**
 * The part of the host report the Backups page reads.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BackupHost = Pick<typeof HostStatus.Type, "kit" | "history" | "providers" | "offline" | "checkedAt">

const steps = {
  now: "Back up now",
  drill: "Test recovery",
  check: "Check backup",
  replicate: "Copy off-site again"
} as const

type Step = keyof typeof steps

const tones = {
  success: "bg-valid-tint text-valid",
  warning: "bg-warning-tint text-warning",
  failed: "bg-danger-tint text-danger",
  neutral: "bg-field text-icon"
} as const

function tone(kind: BackupHealth["kind"]) {
  return kind === "success" || kind === "warning" || kind === "failed" ? tones[kind] : tones.neutral
}

/**
 * The first row of the Backups card. `host` is `undefined` while the host cannot be reached, and it has no `kit` when it
 * does not run the backup service. Both leave the answer and hide the controls.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ArchiveActions({ host, health, next, stale }: {
  host: BackupHost | undefined
  health: BackupHealth
  /** When the next daily backup starts, in Unix milliseconds. */
  next: number | undefined
  /** The host report could not be refreshed. */
  stale: boolean
}) {
  const { href } = useScreen()
  const format = useFormat()
  const refreshReports = useAtomRefresh(recoveryStatusAtom)
  const request = useWrite(archiveRequest)
  const [pending, setPending] = useState<{ readonly id: string; readonly checkedAt: number }>()
  const [visited, visit] = useState("")

  const receipt = host?.history.find((entry) => pending ? entry.id === pending.id : entry.action.startsWith("archive "))
  // The server clock bounds the wait for the host to record the request.
  const unacknowledged = !!pending && !receipt && !!host && host.checkedAt - pending.checkedAt >= hostPickupMillis
  const waiting = !!pending && !receipt && !unacknowledged
  const running = waiting || receipt?.phase === "running"
  const offline = stale || !!host?.offline
  const disabled = offline || running || host?.history[0]?.phase === "running"
  const refreshed = useRef<string | undefined>(undefined)

  // A finished host step writes new backup readings, so read them once per receipt.
  useEffect(() => {
    if (!receipt || receipt.phase === "running" || refreshed.current === receipt.id) return

    refreshed.current = receipt.id
    setPending(undefined)
    refreshReports()
  }, [receipt, refreshReports])

  function start(step: Step) {
    if (!host) return

    setPending({ id: "", checkedAt: host.checkedAt })
    void request.submit(step).then((exit) => {
      if (Exit.isSuccess(exit)) visit(exit.value.id)
      setPending(Exit.isSuccess(exit) ? { id: exit.value.id, checkedAt: host.checkedAt } : undefined)
    })
  }

  // A finished step shows in the history below. Only the one started here, or a failure, also reports up here.
  const reported = receipt && (receipt.phase !== "complete" || receipt.id === visited) ? receipt : undefined
  const alert = health.kind === "warning" || health.kind === "failed"

  return (
    <div className="grid gap-3 px-4 py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className={"grid size-10 shrink-0 place-items-center rounded-lg " + tone(health.kind)}>
          {alert ? <CircleAlertIcon size={20} /> : <ShieldCheckIcon size={20} />}
        </span>
        <div className="grid min-w-0 flex-[1_1_14rem] gap-0.5">
          <h2 className="text-[15px] leading-5 font-medium text-ink">{health.title}</h2>
          <p className="text-xs leading-4 text-pretty text-fg-muted">
            {health.last > 0 && "Last good backup " + whenPhrase(health.last, format) + ". "}
            {next !== undefined && next > 0 && "Next " + whenPhrase(next, format) + "."}
            {!health.last && !next && health.action}
          </p>
        </div>
        {host?.kit && (
          <div className="flex shrink-0 items-center gap-1.5">
            <Button disabled={disabled} loading={running} onClick={() => start("now")}>{steps.now}</Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                bare
                aria-label="More backup actions"
                className="focus-ring inline-grid size-7 place-items-center rounded-md text-fg-muted hover:bg-hover hover:text-fg pointer-coarse:size-11"
              >
                <EllipsisIcon size={16} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem icon={<RotateCcwIcon />} disabled={disabled} onSelect={() => start("drill")}>
                  {steps.drill}
                </DropdownMenuItem>
                <DropdownMenuItem icon={<FileCheckIcon />} disabled={disabled} onSelect={() => start("check")}>
                  {steps.check}
                </DropdownMenuItem>
                {host.providers?.archive && (
                  <DropdownMenuItem icon={<CloudUpload />} disabled={disabled} onSelect={() => start("replicate")}>
                    {steps.replicate}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
      {alert && health.action && (
        <p className={"text-xs leading-4 " + (health.kind === "failed" ? "text-danger-fg" : "text-warning-fg")}>
          {health.action} {health.services && <a className="underline" href={href("services")}>Open Services</a>}
        </p>
      )}
      {waiting && <HostRequestPolling />}
      {offline && host && <p role="alert" className="text-xs text-warning-fg">The server’s host is offline.</p>}
      {request.failure && (
        <p role="alert" className="text-xs text-danger-fg">
          {failureMessage(request.result) ?? "Couldn’t start. Check the host and your sign-in."}
          {request.failure._tag === "FreshSignInRequired" && (
            <>
              {" "}
              <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again</a>
            </>
          )}
        </p>
      )}
      {unacknowledged && (
        <p role="alert" className="text-xs text-warning-fg">The host hasn’t answered yet. Wait before you try again.</p>
      )}
      {reported && (
        <div
          role={reported.phase === "failed" ? "alert" : "status"}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted"
        >
          <span className="font-medium text-fg">
            {Object.entries(steps).find(([step]) => reported.action === "archive " + step)?.[1] ?? "Backup"}
          </span>
          <StatusValue name={reported.phase === "complete" ? "Completed" : reported.phase} />
          <span className={reported.phase === "failed" ? "text-danger-fg" : undefined}>{reported.message}</span>
        </div>
      )}
    </div>
  )
}
