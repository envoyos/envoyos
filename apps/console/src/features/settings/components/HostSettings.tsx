/**
 * Keep the last known revision and any open draft through server restarts.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import {
  type ConfigurationEdit,
  type ConfigurationPlan,
  configurationPlan,
  type ConfigurationRequest,
  type HostProviders,
  runtimeDefaults,
  runtimeKeys,
  runtimeLabels,
  RuntimeSettings
} from "@envoyos/protocol/HostProviders"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { humanize } from "../../../lib/records.ts"
import { hostQuery } from "../../platform/atoms/installations.ts"
import { ProviderSettings } from "../../platform/components/ProviderSettings.tsx"
import { apply, review } from "../atoms/configuration.ts"
import { DomainSettings } from "./DomainSettings.tsx"
import { ServiceLimits } from "./ServiceLimits.tsx"

type Edit = typeof ConfigurationEdit.Type
type Plan = typeof ConfigurationPlan.Type
type Status = typeof HostProviders.Type
type Request = typeof ConfigurationRequest.Type
type Props = {
  status: Status
  host?: typeof Agent.Type
  offline?: boolean
  refresh?: () => void
  verify?: boolean
  plan: (edit: Edit, receive: (plan?: Plan) => void) => void
  submit: (request: Request, complete: (accepted: boolean) => void) => void
}

function LiveSettings() {
  const { operator, view } = useScreen()
  const result = useAtomValue(hostQuery)
  const refresh = useAtomRefresh(hostQuery)
  const registry = operator.runtime.registry
  const planning = useMutation({ registry, atom: review })
  const applying = useMutation({ registry, atom: apply })
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const [waiting, poll] = useState<string>()
  const busy = !!waiting || host?.history[0]?.phase === "running"

  useEffect(() => {
    const timer = setInterval(refresh, busy ? 2000 : 20000)
    return () => clearInterval(timer)
  }, [busy, refresh])

  useEffect(() => {
    if (!waiting) return
    if (host?.history.some((row) => row.id === waiting)) {
      poll(undefined)
      return
    }
  }, [host, waiting])

  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => poll(undefined), 90000)
    return () => clearTimeout(timer)
  }, [waiting])

  if (result._tag === "Initial") {
    if (view.area === "domains") {
      return (
        <Skeleton loading label="Loading workspace domain">
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline p-4 text-sm">
            <div>
              <h2 className="font-medium">Workspace domain</h2>
              <p className="text-xs">Workspace address</p>
            </div>
            <Button disabled variant="secondary">Change domain</Button>
          </section>
        </Skeleton>
      )
    }
    return (
      <Skeleton loading label="Loading host settings">
        <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">{view.page === "services" ? "Service settings" : "Host settings"}</h2>
            <span className="text-xs">Applied revision</span>
          </div>
          <div className="grid gap-3 @min-[520px]:grid-cols-2">
            {runtimeKeys.map((key) => (
              <div key={key} className="grid gap-1 text-sm">
                {runtimeLabels[key]}
                <Input type="number" disabled />
                <span className="min-h-4" />
              </div>
            ))}
          </div>
          <Button className="justify-self-start" disabled>Review changes</Button>
          <span className="text-sm">Manage shared services and credentials</span>
        </section>
      </Skeleton>
    )
  }
  if (!host?.providers) {
    return result._tag === "Failure" ?
      (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          Couldn’t load host settings.
          <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
        </div>
      ) :
      (
        <p role="status" className="text-fg-muted">
          Host settings require a connected installation agent.
        </p>
      )
  }
  if (view.page === "settings" && view.area === "domains") {
    return (
      <DomainSettings
        host={host}
        refresh={refresh}
        offline={result._tag === "Failure" || Date.now() - host.at > 90000}
      />
    )
  }

  return (
    <>
      <Controls
        host={host}
        status={host.providers}
        refresh={refresh}
        offline={result._tag === "Failure" || Date.now() - host.at > 90000}
        verify={failureTag(planning.result) === "FreshSignInRequired" ||
          failureTag(applying.result) === "FreshSignInRequired"}
        plan={(payload, receive) => {
          void planning.submitExit({ payload }).then((exit) => {
            if (exit._tag === "Success") return receive(exit.value)
            refresh()
            receive()
          })
        }}
        submit={(payload, complete) => {
          void applying.submitExit({ payload }).then((exit) => {
            poll(payload.operation)
            refresh()
            complete(exit._tag === "Success")
          })
        }}
      />
    </>
  )
}

function Controls({ status, host, offline, refresh, verify, plan, submit }: Props) {
  const { view, href, rows } = useScreen()
  const services = view.page === "services"
  const { revision, history = [] } = status
  const current = status.runtime ?? runtimeDefaults
  const [draft, update] = useState<{ revision: number; fields: Partial<Record<keyof typeof current, string>> }>()
  const [reviewing, show] = useState<{ edit: Edit; operation: string; proposal?: Plan }>()
  const [busy, wait] = useState(false)
  const [error, report] = useState("")
  const [pending, track] = useState<{ id: string; at: number }>()

  const receipt = host?.history.find((item) =>
    pending ? item.id === pending.id : item.action.startsWith("configuration ")
  )
  const running = host?.history[0]?.phase === "running"
  const missing = pending && !receipt && host && host.at - pending.at > 90000
  const disabled = busy || offline || running || (!!pending && !receipt && !missing)
  const stale = draft && draft.revision !== revision

  useEffect(() => {
    if (!pending || !receipt || receipt.phase === "running") return
    if (receipt.phase === "complete" && receipt.action === "configuration runtime") update(undefined)
    track(undefined)
  }, [pending, receipt])

  useEffect(() => {
    const clear = () => show(undefined)
    window.addEventListener("pagehide", clear)
    return () => window.removeEventListener("pagehide", clear)
  }, [])

  function inspect(edit: Edit, operation: string = crypto.randomUUID()) {
    wait(true)
    report("")
    show({ edit, operation })

    plan(edit, (proposal) => {
      wait(false)
      if (!proposal) report("Couldn’t review these settings. Check the values and the latest revision.")
      else show((open) => open?.operation === operation ? { ...open, proposal } : open)
    })
  }

  function confirm() {
    if (!reviewing?.proposal) return
    const { operation, proposal, edit } = reviewing
    wait(true)

    submit({ action: "configuration", operation, edit, approveRestart: proposal.restart }, (accepted) => {
      wait(false)
      if (!accepted) {
        report("Couldn’t confirm submission. Check host activity before retrying.")
        show((open) => open?.operation === operation ? { edit, operation } : open)
        return
      }

      if (host) track({ id: operation, at: host.at })
      else update(undefined)
      show(undefined)
    })
  }

  const proposal = reviewing?.proposal
  const changed = !!reviewing && reviewing.edit.revision !== revision

  return (
    <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium text-ink">{services ? "Service settings" : "Host settings"}</h2>
        <span className="text-xs text-fg-muted">{host ? "Applied" : "Preview"} revision {revision}</span>
      </div>
      {offline && (
        <p role="alert">
          Host unavailable. Showing the last known settings.{" "}
          <Button variant="ghost" onClick={() => refresh?.()}>Retry</Button>
        </p>
      )}
      {pending && !receipt && (
        <p role="status">
          {missing
            ? "The host hasn’t confirmed this change. Refresh and check the revision before trying again."
            : "Waiting for the host…"}
        </p>
      )}
      {receipt && (
        <p role={receipt.phase === "failed" ? "alert" : "status"}>
          <span className="block font-medium">{humanize(receipt.action)}</span>
          {receipt.message}
        </p>
      )}
      {status.drift && (
        <p role="alert">
          The settings file changed outside Console. Restore the last verified settings before making changes.
          {revision > 0
            ? (
              <Button
                variant="secondary"
                disabled={disabled}
                onClick={() => inspect({ action: "reconcile", revision })}
              >
                Review restoration
              </Button>
            )
            : " Recover the matching installation kit offline."}
        </p>
      )}
      {!status.drift && (
        <>
          {!services && (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                if (!draft || stale || disabled) return
                const settings = Object.fromEntries(
                  runtimeKeys.map((key) => [key, Number(draft.fields[key] ?? current[key])])
                )
                if (Schema.is(RuntimeSettings)(settings)) inspect({ action: "runtime", settings, revision })
              }}
            >
              <div className="grid gap-3 @min-[520px]:grid-cols-2">
                {runtimeKeys.map((key) => (
                  <label className="grid gap-1 text-sm" key={key}>
                    {runtimeLabels[key]}
                    <Input
                      type="number"
                      required
                      min={key === "refreshSeconds" ? 30 : 1}
                      max={key === "refreshSeconds" ? 300 : 1000000}
                      value={draft?.fields[key] ?? String(current[key])}
                      disabled={!!pending && !missing}
                      onChange={(event) =>
                        update({
                          revision: draft?.revision ?? revision,
                          fields: { ...draft?.fields, [key]: event.target.value }
                        })}
                    />
                    <span className="min-h-4 text-xs text-fg-muted">
                      {draft?.fields[key] !== undefined && draft.fields[key] !== String(current[key]) && (
                        <>Currently {current[key]}</>
                      )}
                    </span>
                  </label>
                ))}
              </div>
              {stale && (
                <p role="alert">
                  Another change was applied. Your edited values are still here.
                  <Button type="button" variant="secondary" onClick={() => update({ ...draft, revision })}>
                    Compare with revision {revision}
                  </Button>
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={disabled || stale ||
                    !runtimeKeys.some((key) => Number(draft?.fields[key] ?? current[key]) !== current[key])}
                >
                  Review changes
                </Button>
                {draft && (
                  <Button type="button" variant="ghost" onClick={() => update(undefined)}>Discard draft</Button>
                )}
              </div>
            </form>
          )}
          {services ?
            (
              <>
                {host && (
                  <ProviderSettings
                    status={status}
                    history={host.history}
                    rows={rows}
                    disabled={!!disabled}
                    send={(edit) => inspect(edit)}
                  />
                )}
                <ServiceLimits
                  key={status.revision}
                  status={status}
                  disabled={!!disabled}
                  review={(edit) => inspect(edit)}
                />
              </>
            ) :
            <a className="text-sm underline" href={href("services")}>Manage shared services and credentials</a>}
        </>
      )}
      {!!history.length && (
        <details className="border-t pt-3">
          <summary className="cursor-pointer">Revision history</summary>
          <Button
            className="my-2"
            size="sm"
            variant="secondary"
            disabled={disabled || !!status.drift}
            onClick={() => inspect({ action: "rollback", revision })}
          >
            Restore revision {revision - 1}
          </Button>
          {history.map((row) => (
            <div className="grid gap-1 border-t border-hairline py-2 text-xs" key={row.revision}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">Revision {row.revision}</span>
                <time className="tabular-nums text-fg-muted">{new Date(row.at).toLocaleString()}</time>
              </div>
              <p>{row.changes.join(", ")}</p>
            </div>
          ))}
        </details>
      )}
      <Dialog
        open={!!reviewing}
        onOpenChange={(open) => {
          if (!open && !busy) show(undefined)
        }}
      >
        {reviewing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{services ? "Review service settings" : "Review host settings"}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              {proposal && (
                <>
                  <p>
                    <span className="block text-xs text-fg-muted">Current revision {revision}</span>
                    {reviewing.edit.action === "reconcile"
                      ? "Restore verified copy"
                      : proposal.revision === reviewing.edit.revision
                      ? "Test only"
                      : "Proposed revision " + proposal.revision}
                  </p>
                  <ul>{proposal.changes.map((change) => <li key={change}>{change}</li>)}</ul>
                  <p>
                    {proposal.restart ? "The server will restart. Requests may briefly fail." : "No restart needed."}
                    {" "}
                    {proposal.edge && "The edge will reload."}
                  </p>
                </>
              )}
              {busy && !proposal && (
                <Skeleton loading label="Reviewing settings">
                  <div className="grid gap-3">
                    <p>
                      <span className="block text-xs">Current revision</span>Proposed revision
                    </p>
                    <p>Review the proposed changes to your settings.</p>
                    <p>Restart requirements</p>
                  </div>
                </Skeleton>
              )}
              {busy && proposal && <p role="status" className="sr-only">Applying settings…</p>}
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
              {error && <p role="alert">{error}</p>}
              {offline && <p role="alert">Waiting for the host to reconnect.</p>}
              {changed && <p role="alert">Revision {revision} is now active. Review your changes again.</p>}
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => show(undefined)}>Cancel</Button>
              {changed && reviewing.edit.action === "runtime" ?
                <Button onClick={() => show(undefined)}>Return to draft</Button> :
                busy && !proposal ?
                (
                  <Skeleton loading label="Preparing review">
                    <Button disabled>Apply changes</Button>
                  </Skeleton>
                ) :
                (!proposal || changed) ?
                (
                  <Button
                    disabled={disabled || (changed && reviewing.edit.action === "rollback")}
                    onClick={() => inspect({ ...reviewing.edit, revision }, reviewing.operation)}
                  >
                    Retry review
                  </Button>
                ) :
                (
                  <Button loading={busy} disabled={disabled} onClick={() => confirm()}>
                    {proposal.restart
                      ? "Approve restart and apply"
                      : proposal.revision === revision
                      ? "Test connection"
                      : "Apply changes"}
                  </Button>
                )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}

/** @internal */
export function HostSettings() {
  const { operator, view } = useScreen()
  const simulation = operator.settingsPreview
  const [status, set] = useState(simulation?.current)

  if (!operator.preview) return <LiveSettings />
  if (view.area === "domains") {
    return (
      <p className="text-fg-muted">
        Domain changes require a connected installation agent. Preview uses example hosts.
      </p>
    )
  }
  if (!simulation || !status) return null

  return (
    <Controls
      status={status}
      plan={(edit, receive) => receive(configurationPlan(status, edit))}
      submit={(request, complete) => {
        const next = simulation.apply(request)
        if (next) set(next)
        complete(!!next)
      }}
    />
  )
}
