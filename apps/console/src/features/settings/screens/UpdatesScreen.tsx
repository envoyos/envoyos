/**
 * Review the host release and independent app versions.
 * @stability unstable
 * @since 0.0.1
 */
import { Installed } from "@envoyos/api/Installations"
import { installation, type releaseAction } from "@envoyos/protocol/Installation"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useMutation, useQuery } from "@envoyos/react/Requests"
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
import { ArrowRightIcon, CheckCircle2, DownloadIcon, RefreshCwIcon, ServerIcon } from "@envoyos/ui/icons"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useEffect, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { ApplicationHost } from "../../platform/components/ApplicationHost.tsx"
import { installationQuery } from "../atoms/installation.ts"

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

  const problem = failed && (
    <p role="alert" className="text-xs text-danger">
      Couldn’t queue this change. Refresh to check for another request or a newer release.
    </p>
  )
  const state = available ? "Update available" : checkedAt ? "No update available" : "Ready to check"

  return (
    <div className="mx-auto grid max-w-3xl gap-5 p-3 @min-[720px]:px-[22px] @min-[720px]:py-5">
      <section className="grid gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">System updates</h2>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => send({ action: "check" })}>
            <RefreshCwIcon size={14} /> Check for updates
          </Button>
        </header>
        <div className="overflow-hidden rounded-lg border border-hairline">
          <div className="flex flex-wrap items-center gap-4 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-solid/10 text-accent">
              {available
                ? <DownloadIcon size={20} />
                : checkedAt
                ? <CheckCircle2 size={20} />
                : <ServerIcon size={20} />}
            </span>
            <div className="mr-auto grid min-w-0 gap-1 wrap-anywhere">
              <h3 className="flex flex-wrap items-center gap-2 text-base font-medium tabular-nums">
                v{version}
                {available && (
                  <>
                    <ArrowRightIcon size={15} className="text-fg-muted" /> v{available}
                  </>
                )}
              </h3>
              <p className="text-xs text-fg-muted">{state}</p>
            </div>
            {available && approval && !scheduled && (
              <Button
                size="sm"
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
          {available && (status.notes || migrations !== undefined) && (
            <div className="grid gap-1 border-t border-hairline px-4 py-3 text-xs">
              {status.notes && <p className="whitespace-pre-line wrap-anywhere">{status.notes}</p>}
              {migrations !== undefined && (
                <p className="text-fg-muted">{migrations} database {migrations === 1 ? "migration" : "migrations"}</p>
              )}
            </div>
          )}
          {scheduled ?
            (
              <div className="grid gap-2 border-t border-hairline px-4 py-3 text-sm">
                <p>
                  Version {scheduled.version} {scheduled.paused ? "is on hold. Scheduled for" : "is scheduled for"}{" "}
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
              <div className="flex flex-wrap items-end gap-3 border-t border-hairline px-4 py-3 text-xs">
                <label className="grid gap-1">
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
                <label className="grid min-w-0 gap-1">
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
                  size="sm"
                  disabled={busy}
                  onClick={() => setReview({
                    change: { action: "schedule", version: available, approval, hour, zone },
                    title: "Schedule version " + available + "?",
                    description: "The next host check during the " + String(hour).padStart(2, "0") + ":00 hour in " +
                      zone +
                      " will recheck this release, back up the installation and update it. This may start immediately if the window is open. Expect brief downtime. A changed release or failure pauses the schedule." +
                      (migrations ? " Rolling back will require a backup restore and loss of later writes." : ""),
                    confirm: "Schedule update"
                  })}
                >
                  Schedule update
                </Button>
              </div>
            )}
          {rollback && (
            <div className="flex flex-wrap items-center gap-3 border-t border-hairline px-4 py-3 text-xs">
              <div className="mr-auto grid min-w-0 gap-1 wrap-anywhere">
                <p className="font-medium">Previous version v{rollback.version}</p>
                <p className="text-fg-muted">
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
          <dl className="grid gap-3 border-t border-hairline bg-panel px-4 py-3 text-xs @min-[480px]:grid-cols-[1fr_1fr_auto] [&_dt]:mb-1 [&_dt]:text-fg-muted">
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
              <dd>{checkedAt ? new Date(checkedAt).toLocaleString() : "Never"}</dd>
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
    <section className="mx-auto grid max-w-md justify-items-center gap-2 px-4 py-20 text-center">
      <ServerIcon size={24} className="mb-2 text-fg-muted" />
      <h2 className="font-medium">Updates are managed on the host</h2>
      <p className="text-fg-muted">
        Run envoyos service on the host to check host releases from Console.
      </p>
      <InstalledReleases />
    </section>
  )
}

function InstalledReleases() {
  const { operator, view, href } = useScreen()
  const { result, refresh } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-3 text-sm">
        Couldn’t load installed apps.
        <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
      </div>
    )
  }
  const apps = result._tag === "Initial"
    ? [{
      id: "app",
      slug: "Application",
      name: "Application name",
      publisher: "Publisher",
      version: "1.0.0",
      status: "active",
      healthy: true
    }]
    : result.value.map((row) => row.installation).filter(Schema.is(Installed))
  if (!apps.length) return null
  return (
    <Skeleton loading={result._tag === "Initial"} label="Loading installed apps" className="w-full">
      <section className="grid w-full gap-3 text-left">
        <h2 className="font-medium">Installed apps</h2>
        <ul className="divide-y divide-hairline rounded-lg border border-hairline">
          {apps.map((app) => (
            <li key={app.id}>
              <a
                className="focus-ring flex items-center gap-3 rounded-lg p-4 transition-colors duration-150 hover:bg-hover"
                href={href("applications", app.slug)}
              >
                <AppMark app={app.slug} large />
                <div className="mr-auto min-w-0">
                  <h3 className="truncate font-medium">{app.name}</h3>
                  <p className="truncate text-xs text-fg-muted" title={app.publisher}>{app.publisher}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs">
                  <StatusValue name={app.status === "active" && !app.healthy ? "unhealthy" : app.status} />
                  <span className="text-fg-muted tabular-nums">{app.version}</span>
                </div>
                <ArrowRightIcon size={14} />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </Skeleton>
  )
}
