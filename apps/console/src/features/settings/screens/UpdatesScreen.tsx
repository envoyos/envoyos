/**
 * Review the host release and independent app versions.
 * @stability unstable
 * @since 0.0.1
 */
import { installation, type releaseAction } from "@envoyos/protocol/Installation"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import {
  CalendarIcon,
  CheckCircle2,
  DatabaseIcon,
  DownloadIcon,
  HistoryIcon,
  RefreshCwIcon,
  ServerIcon
} from "@envoyos/ui/icons"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useEffect, useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { display } from "../../../lib/records.ts"
import { ApplicationHost } from "../../platform/components/ApplicationHost.tsx"
import { installationQuery } from "../atoms/installation.ts"
import { InstalledReleases } from "../components/InstalledReleases.tsx"

type Change = typeof releaseAction.Type

interface Review {
  change: Change
  title: string
  description: string
  confirm: string
}

function Release({ status }: { status: typeof installation.Type }) {
  const { operator, pending: loading } = useScreen()
  const command = operator.command("installationChange")
  const { submit, result } = useMutation(command)
  const [review, setReview] = useState<Review>()

  const { available, approval, version, migrations, pending, checkedAt, scheduled, rollback } = status
  const [hour, setHour] = useState(3)
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
  const zones = Array.from(new Set(["UTC", zone, ...Intl.supportedValuesOf("timeZone")]))
  const busy = loading || result.waiting || pending
  const failed = result._tag === "Failure" && !result.waiting
  const verify = failed && failureTag(result) === "FreshSignInRequired"

  const close = () => {
    setReview(undefined)
    command.registry.set(command.atom, Atom.Reset)
  }

  const send = (row: Change) => submit({ row, value: "", key: crypto.randomUUID() })

  useSavedChange(
    !loading && result._tag === "Success" && !result.waiting,
    operator.preview ? "Preview updated" : "Request queued",
    close
  )

  useEffect(() => {
    if ((!pending && !scheduled) || operator.preview) return

    const timer = window.setInterval(() => operator.runtime.registry.refresh(installationQuery), pending ? 5000 : 60000)

    return () => window.clearInterval(timer)
  }, [operator, pending, scheduled])

  const problem = verify ?
    (
      <p role="alert" className="text-xs text-danger">
        Release changes need a recent sign-in.{" "}
        <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again to continue</a>
      </p>
    ) :
    failed && (
      <p role="alert" className="text-xs text-danger">
        Couldn’t queue this change. Refresh to check for another request or a newer release.
      </p>
    )

  const state = available ? "Update available" : checkedAt ? "No update available" : "Ready to check"

  return (
    <div className="mx-auto grid max-w-[900px] gap-6 px-3 pt-3 pb-16 @min-[720px]:px-[22px] @min-[720px]:pt-5">
      <section className="grid min-w-0 gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-ink">System updates</h2>
          <Button variant="secondary" disabled={busy} onClick={() => send({ action: "check" })}>
            <RefreshCwIcon size={14} /> Check for updates
          </Button>
        </header>
        <div className="grid overflow-hidden rounded-xl border border-hairline @min-[670px]:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="grid min-w-0 content-center justify-items-start gap-4 p-5 wrap-anywhere @min-[670px]:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-solid/10 text-accent">
                {available
                  ? <DownloadIcon size={24} />
                  : checkedAt
                  ? <CheckCircle2 size={24} />
                  : <ServerIcon size={24} />}
              </span>
              <div>
                <p className="mb-0.5 text-xs text-fg-muted">{state}</p>
                <h3 className="text-xl font-[550] tracking-tight text-ink">EnvoyOS v{available ?? version}</h3>
              </div>
            </div>
            {available && status.notes && <p className="whitespace-pre-line leading-relaxed">{status.notes}</p>}
            {available && migrations !== undefined && (
              <p className="flex items-center gap-1.5 text-xs text-fg-muted">
                <DatabaseIcon size={14} />
                {migrations} database {migrations === 1 ? "migration" : "migrations"}
              </p>
            )}
            {available && approval && !scheduled && (
              <Button
                size="md"
                disabled={busy}
                onClick={() => setReview({
                  change: { action: "apply", version: available, approval },
                  title: "Install version " + available + "?",
                  description:
                    "Core will stop while the host verifies a backup, restores it on a fresh volume and checks service health. " +
                    (migrations
                      ? "The schema will change. Returning to this version requires restoring a backup and losing later writes."
                      : "You can roll back to this version with current records until the next update."),
                  confirm: "Install update"
                })}
              >
                Review update
              </Button>
            )}
          </div>
          <dl className="grid content-center gap-3 border-t border-hairline bg-panel p-5 text-xs @min-[670px]:border-t-0 @min-[670px]:border-l [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dt]:text-fg-muted [&_dd]:text-right [&_dd]:wrap-anywhere">
            <div>
              <dt>Installed</dt>
              <dd className="font-mono">v{version}</dd>
            </div>
            <div>
              <dt>Channel</dt>
              <dd className="capitalize">{status.channel}</dd>
            </div>
            <div>
              <dt>Updates</dt>
              <dd>{status.mode === "auto" ? "Automatic" : "Notify only"}</dd>
            </div>
            <div>
              <dt>Last checked</dt>
              <dd>{checkedAt ? display("checked", checkedAt) : "Never"}</dd>
            </div>
          </dl>
        </div>
        {(pending || status.result) && (
          <p role="status" className="text-xs text-fg-muted wrap-anywhere">
            {status.progress ?? (pending ? "Waiting for the host to process your request…" : status.result)}
          </p>
        )}
        {!review && problem}
      </section>
      {(scheduled || (available && approval) || rollback) && (
        <section className="grid min-w-0 gap-3">
          <h2 className="text-sm font-medium text-ink">Maintenance</h2>
          <div className="divide-y divide-hairline rounded-xl border border-hairline">
            {scheduled ?
              (
                <div className="grid gap-2 p-4">
                  <h3 className="flex items-center gap-2 font-medium">
                    <CalendarIcon size={16} className="text-fg-muted" />Scheduled update
                  </h3>
                  <p>
                    Version {scheduled.version} {scheduled.paused ? "is on hold. Scheduled for" : "is scheduled for"}
                    {" "}
                    {String(scheduled.hour).padStart(2, "0")}:00 {scheduled.zone}
                  </p>
                  <p className="text-xs text-fg-muted">
                    Automatic updates are paused until this version installs or you cancel the schedule.
                  </p>
                  <div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setReview({
                        change: { action: "cancel", version: scheduled.version },
                        title: "Cancel scheduled version " + scheduled.version + "?",
                        description: status.mode === "auto"
                          ? "The automatic policy will resume. It may install a newer release at the next check."
                          : "The host will resume checking for releases without installing them.",
                        confirm: "Cancel schedule"
                      })}
                    >
                      Cancel schedule
                    </Button>
                  </div>
                </div>
              ) :
              available && approval && (
                <div className="grid gap-3 p-4">
                  <h3 className="flex items-center gap-2 font-medium">
                    <CalendarIcon size={16} className="text-fg-muted" />Schedule installation
                  </h3>
                  <div className="grid items-end gap-3 text-xs text-fg-muted @min-[540px]:grid-cols-[8rem_minmax(0,1fr)_auto]">
                    <label className="grid gap-1.5">
                      Maintenance hour<NativeSelect
                        disabled={busy}
                        value={hour}
                        onChange={(event) => setHour(Number(event.target.value))}
                      >
                        {Array.from({ length: 24 }, (_, i) => (
                          <option key={i} value={i}>{String(i).padStart(2, "0")}:00</option>
                        ))}
                      </NativeSelect>
                    </label>
                    <label className="grid min-w-0 gap-1.5">
                      Time zone<NativeSelect
                        disabled={busy}
                        value={zone}
                        onChange={(event) => setZone(event.target.value)}
                      >
                        {zones.map((name) => <option key={name}>{name}</option>)}
                      </NativeSelect>
                    </label>
                    <Button
                      variant="secondary"
                      className="h-8"
                      disabled={busy}
                      onClick={() => setReview({
                        change: { action: "schedule", version: available, approval, hour, zone },
                        title: "Schedule version " + available + "?",
                        description: "The next host check during the " + String(hour).padStart(2, "0") +
                          ":00 hour in " +
                          zone +
                          " will recheck this release, back up the installation and update it. This may start immediately if the window is open. Expect brief downtime. A changed release or failure pauses the schedule." +
                          (migrations ? " Rolling back will require a backup restore and loss of later writes." : ""),
                        confirm: "Schedule update"
                      })}
                    >
                      Schedule update
                    </Button>
                  </div>
                </div>
              )}
            {rollback && (
              <div className="flex flex-wrap items-center gap-3 p-4">
                <div className="mr-auto grid min-w-0 gap-1 wrap-anywhere">
                  <h3 className="flex items-center gap-2 font-medium">
                    <HistoryIcon size={16} className="text-fg-muted" />Previous version v{rollback.version}
                  </h3>
                  <p className="text-xs text-fg-muted">
                    {!rollback.compatible
                      ? "The database schema changed. Returning to this version requires a backup restore."
                      : scheduled
                      ? "Cancel the scheduled update before rolling back."
                      : "Roll back with current records until the next update."}
                  </p>
                </div>
                {rollback.compatible && !scheduled && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setReview({
                      change: { action: "rollback", version: rollback.version, approval: rollback.approval },
                      title: "Roll back to version " + rollback.version + "?",
                      description:
                        "The host will check app compatibility and restart Core with the current database. Expect brief downtime. Automatic updates will skip version " +
                        version + ".",
                      confirm: "Roll back"
                    })}
                  >
                    Review rollback
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>
      )}
      <InstalledReleases />
      {review && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !result.waiting) close()
          }}
        >
          <DialogContent className="sm:w-[420px]" showClose={!result.waiting}>
            <DialogHeader>
              <DialogTitle>{review.title}</DialogTitle>
              <DialogDescription>{review.description}</DialogDescription>
            </DialogHeader>
            {problem && <div className="px-5 pb-3">{problem}</div>}
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" disabled={result.waiting} />}>Cancel</DialogClose>
              <Button loading={result.waiting} disabled={busy} onClick={() => send(review.change)}>
                {review.confirm}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

/** @internal */
export function UpdatesScreen() {
  const { operator } = useScreen()

  return (
    <>
      <PlatformUpdates />
      {!operator.preview && <ApplicationHost updatesOnly />}
    </>
  )
}

function PlatformUpdates() {
  const { rows } = useScreen()
  const status = rows[0]

  if (Schema.is(installation)(status)) return <Release status={status} />

  return (
    <div className="mx-auto grid max-w-[900px] gap-6 px-3 py-5 @min-[720px]:px-[22px]">
      <section className="grid justify-items-center gap-2 rounded-xl border border-hairline px-4 py-10 text-center">
        <ServerIcon size={24} className="mb-2 text-fg-muted" />
        <h2 className="font-medium">Updates are managed on the host</h2>
        <p className="text-fg-muted">
          Run envoyos service on the host to check host releases from Console.
        </p>
      </section>
      <InstalledReleases />
    </div>
  )
}
