/**
 * Review a specific release or change one app in the installed catalog.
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
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useEffect, useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { installationQuery } from "../atoms/installation.ts"

type Change = typeof releaseAction.Type

interface Review {
  change: Change
  title: string
  description: string
  confirm: string
}

function Release({ status }: { status: typeof installation.Type }) {
  const { operator } = useScreen()
  const command = operator.command("installationChange")
  const { submit, result } = useMutation(command)
  const [review, setReview] = useState<Review>()
  const { available, version, migrations, pending, apps, checkedAt } = status
  const busy = result.waiting || pending
  const failed = result._tag === "Failure" && !result.waiting
  const close = () => {
    setReview(undefined)
    command.registry.set(command.atom, Atom.Reset)
  }
  const send = (row: Change) => submit({ row, value: "", key: crypto.randomUUID() })
  useSavedChange(
    result._tag === "Success" && !result.waiting,
    operator.preview ? "Preview updated" : "Request queued",
    close
  )

  useEffect(() => {
    if (!pending || operator.preview) return

    const timer = window.setInterval(() => operator.runtime.registry.refresh(installationQuery), 5000)

    return () => window.clearInterval(timer)
  }, [operator, pending])

  const problem = failed && (
    <p role="alert" className="text-xs text-danger">
      Couldn’t queue this change. Refresh to check for another request or a newer release.
    </p>
  )
  const state = available ? "Update available" : checkedAt ? "No update available" : "Ready to check"

  return (
    <div className="mx-auto grid max-w-3xl gap-7 p-4 @min-[640px]:p-6">
      <section className="grid gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">System updates</h2>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => send({ action: "check" })}>
            <RefreshCwIcon size={14} /> Check for updates
          </Button>
        </header>
        <div className="overflow-hidden rounded-xl border border-hairline">
          <div className="flex flex-wrap items-center gap-4 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-solid/10 text-accent">
              {available
                ? <DownloadIcon size={20} />
                : checkedAt
                ? <CheckCircle2 size={20} />
                : <ServerIcon size={20} />}
            </span>
            <div className="mr-auto grid gap-1">
              <h3 className="flex items-center gap-2 text-base font-medium tabular-nums">
                v{version}
                {available && (
                  <>
                    <ArrowRightIcon size={15} className="text-fg-muted" /> v{available}
                  </>
                )}
              </h3>
              <p className="text-xs text-fg-muted">{state}</p>
            </div>
            {available && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => setReview({
                  change: { action: "apply", version: available },
                  title: "Install version " + available + "?",
                  description:
                    "The host will back up this installation before updating. Services may be briefly unavailable. New apps stay disabled.",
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
            {pending ? "Waiting for the host to process your request…" : status.result}
          </p>
        )}
        {!review && problem}
      </section>
      <section className="grid gap-3">
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-medium">App catalog</h2>
          <span className="text-xs text-fg-muted">
            {apps.filter((app) => app.enabled).length} of {apps.length} enabled
          </span>
        </header>
        <ul className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline">
          {!apps.length && <li className="p-4 text-fg-muted">No optional apps in this release.</li>}
          {apps.map((app) => (
            <li key={app.id} className="flex items-center gap-3 p-4">
              <AppMark app={app.id} large />
              <div className="mr-auto min-w-0 space-y-1">
                <h3 className="flex flex-wrap items-center gap-2 font-medium wrap-anywhere">
                  {app.name}
                  <span className="inline-flex items-center gap-1.5 text-xs font-normal text-fg-muted">
                    <span className={"size-1.5 rounded-full " + (app.enabled ? "bg-teal-500" : "bg-icon-muted")} />
                    {app.enabled ? "Enabled" : "Disabled"}
                  </span>
                </h3>
                {app.description && <p className="text-xs text-fg-muted wrap-anywhere">{app.description}</p>}
              </div>
              <Button
                size="sm"
                className="w-20 shrink-0"
                disabled={busy}
                variant={app.enabled ? "ghost" : "secondary"}
                aria-label={(app.enabled ? "Disable " : "Enable ") + app.name}
                onClick={() => setReview({
                  change: { action: app.enabled ? "disable" : "enable", app: app.id },
                  title: (app.enabled ? "Disable " : "Enable ") + app.name + "?",
                  description: app.enabled
                    ? "The app will become unavailable. Its stored data will be preserved. The host may restart services."
                    : "The host will activate this app and may restart services. Check its DNS and HTTPS settings before opening it.",
                  confirm: app.enabled ? "Disable app" : "Enable app"
                })}
              >
                {app.enabled ? "Disable" : "Enable"}
              </Button>
            </li>
          ))}
        </ul>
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
              <Button disabled={busy} onClick={() => send(review.change)}>
                {result.waiting ? "Submitting…" : review.confirm}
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
  const { rows } = useScreen()
  const status = rows[0]
  if (Schema.is(installation)(status)) return <Release status={status} />

  return (
    <section className="mx-auto grid max-w-md justify-items-center gap-2 px-4 py-20 text-center">
      <ServerIcon size={24} className="mb-2 text-fg-muted" />
      <h2 className="font-medium">Updates are managed on the host</h2>
      <p className="text-fg-muted">
        Run envoyos service on the host to check releases and manage apps from Console.
      </p>
      <InstalledReleases />
    </section>
  )
}

function InstalledReleases() {
  const { operator, view, href } = useScreen()
  const { result } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  if (result._tag === "Failure") return <p role="alert">Couldn’t load installed releases.</p>
  if (result._tag !== "Success") return null
  const apps = result.value.map((row) => row.installation).filter(Schema.is(Installed))
  if (!apps.length) return null
  return (
    <section className="grid w-full gap-3 text-left">
      <h2 className="font-medium">Independent apps</h2>
      <ul className="divide-y divide-hairline rounded-xl border border-hairline">
        {apps.map((app) => (
          <li key={app.id}>
            <a className="flex items-center gap-3 rounded-xl p-4 hover:bg-hover" href={href("applications", app.slug)}>
              <AppMark app={app.slug} large />
              <div className="mr-auto min-w-0">
                <h3 className="truncate font-medium">{app.name}</h3>
                <p className="truncate text-xs text-fg-muted">
                  {app.publisher} · {app.status === "active" && !app.healthy ? "unhealthy" : app.status}
                </p>
              </div>
              <span className="text-xs text-fg-muted">{app.version}</span>
              <ArrowRightIcon size={14} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
