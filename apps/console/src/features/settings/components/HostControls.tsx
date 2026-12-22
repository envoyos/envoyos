/**
 * Review settings against the applied revision and track the host receipt.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import {
  type ConfigurationEdit,
  type ConfigurationPlan,
  type ConfigurationRequest,
  type HostProviders,
  runtimeDefaults,
  runtimeKeys
} from "@envoyos/protocol/HostProviders"
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useEffect, useState } from "react"

import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { ProviderSettings } from "../../platform/components/ProviderSettings.tsx"
import type { ServiceCheck } from "../atoms/services.ts"
import { RuntimeSettingsForm } from "../model/hostSettingsForm.ts"
import { RuntimeFields, runtimeUnit } from "./RuntimeFields.tsx"
import { ServiceLimits } from "./ServiceLimits.tsx"
import { StaleDraft } from "./StaleDraft.tsx"

type Edit = typeof ConfigurationEdit.Type
type Plan = typeof ConfigurationPlan.Type
type Status = typeof HostProviders.Type
type Request = typeof ConfigurationRequest.Type
type Props = {
  status: Status
  /** Show the provider and service limit forms instead of the runtime form. */
  services: boolean
  checks: ReadonlyArray<ServiceCheck>
  host?: typeof Agent.Type
  offline?: boolean
  refresh?: () => void
  verify?: boolean
  plan: (edit: Edit, receive: (plan?: Plan) => void) => void
  submit: (request: Request, complete: (accepted: boolean) => void) => void
}

// The revision each form's draft was started at, kept apart from the values so a newer revision can show the stale
// banner without losing the edit.
type Drafts = { readonly runtime?: number | undefined; readonly services?: number | undefined }

/**
 * Edits the host's runtime settings as drafts, reviews them against the applied revision and tracks the host receipt.
 * @internal
 */
export function HostControls({ status, services, checks, host, offline, refresh, verify, plan, submit }: Props) {
  const { revision, history = [] } = status
  const format = useFormat()

  const current = status.runtime ?? runtimeDefaults
  const [drafts, setDrafts] = useState<Drafts>({})
  const [reviewing, show] = useState<{ edit: Edit; operation: string; proposal?: Plan }>()
  const [busy, wait] = useState(false)
  const [error, report] = useState("")
  const [pending, track] = useState<{ id: string; at: number }>()
  // Older receipts stay in Revision history, so a failure from an earlier visit is not announced again.
  const [opened] = useState(() => host?.at ?? Date.now())

  const receipt = host?.history.find((item) =>
    pending ? item.id === pending.id : item.action.startsWith("configuration ") && item.at >= opened
  )
  const running = host?.history[0]?.phase === "running"
  const missing = pending && !receipt && host && host.at - pending.at > 90000
  const disabled = busy || offline || running || (!!pending && !receipt && !missing)
  const stale = drafts.runtime !== undefined && drafts.runtime !== revision
  const edited = (form: keyof Drafts) =>
    setDrafts((open) => open[form] === undefined ? { ...open, [form]: revision } : open)
  const discard = (form: keyof Drafts) => setDrafts((open) => ({ ...open, [form]: undefined }))

  const runtime = useForm({
    defaultValues: Schema.encodeSync(RuntimeSettingsForm)(current),
    validators: { onChange: Schema.toStandardSchemaV1(RuntimeSettingsForm) },
    onSubmit: ({ value }) => {
      if (stale || disabled) return

      inspect({ action: "runtime", settings: Schema.decodeSync(RuntimeSettingsForm)(value), revision })
    }
  })

  // Without a draft the form follows the applied values.
  useEffect(() => {
    if (drafts.runtime === undefined) runtime.reset(Schema.encodeSync(RuntimeSettingsForm)(current))
  }, [current, drafts.runtime, runtime])

  useEffect(() => {
    if (!pending || !receipt || receipt.phase === "running") return
    if (receipt.phase === "complete" && receipt.action === "configuration runtime") discard("runtime")
    if (receipt.phase === "complete" && receipt.action === "configuration services") discard("services")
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
      else if (edit.action === "runtime" || edit.action === "services") discard(edit.action)
      show(undefined)
    })
  }

  const proposal = reviewing?.proposal
  const changed = !!reviewing && reviewing.edit.revision !== revision

  return (
    <section
      className={services
        ? "grid min-w-0 gap-3 rounded-lg border border-hairline p-4 wrap-anywhere"
        : "grid min-w-0 gap-3 wrap-anywhere"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-ink">{services ? "Service settings" : "Host settings"}</h2>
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
              noValidate
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                void runtime.handleSubmit()
              }}
            >
              <RuntimeFields
                current={current}
                input={(key, label) => (
                  <runtime.Field name={key}>
                    {(field) => {
                      const error = fieldError(field.state.meta)

                      return (
                        <Field className="grid justify-items-end gap-1" invalid={!!error}>
                          <span className="flex items-center gap-2 text-xs text-fg-muted">
                            <Input
                              className="w-24 text-right tabular-nums"
                              aria-label={label}
                              type="number"
                              value={field.state.value}
                              disabled={!!pending && !missing}
                              onBlur={field.handleBlur}
                              onChange={(event) => {
                                field.handleChange(event.target.value)
                                edited("runtime")
                              }}
                            />
                            <span className="w-14">{runtimeUnit(key)}</span>
                          </span>
                          {field.state.value !== String(current[key]) && (
                            <span className="text-xs text-accent">Currently {current[key]}</span>
                          )}
                          {error && <FieldError role="alert">{error}</FieldError>}
                        </Field>
                      )
                    }}
                  </runtime.Field>
                )}
              />
              {stale && <StaleDraft revision={revision} compare={() => setDrafts({ ...drafts, runtime: revision })} />}
              <runtime.Subscribe selector={(state) => state.submissionAttempts > 0 && !state.isValid}>
                {(rejected) => rejected && <p role="alert" className="text-danger">Check the highlighted fields.</p>}
              </runtime.Subscribe>
              <runtime.Subscribe selector={(state) => state.values}>
                {(values) => (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {drafts.runtime !== undefined && (
                      <Button type="button" variant="ghost" onClick={() => discard("runtime")}>Discard draft</Button>
                    )}
                    <Button
                      type="submit"
                      disabled={disabled || stale || runtimeKeys.every((key) => values[key] === String(current[key]))}
                    >
                      Review changes
                    </Button>
                  </div>
                )}
              </runtime.Subscribe>
            </form>
          )}
          {services &&
            (
              <>
                {host && (
                  <ProviderSettings
                    status={status}
                    history={host.history}
                    rows={checks}
                    disabled={!!disabled}
                    send={(edit) => inspect(edit)}
                  />
                )}
                <ServiceLimits
                  status={status}
                  disabled={!!disabled}
                  draft={drafts.services}
                  edited={() => edited("services")}
                  discard={() => discard("services")}
                  compare={() => setDrafts({ ...drafts, services: revision })}
                  review={(edit) => inspect(edit)}
                />
              </>
            )}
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
                <time className="tabular-nums text-fg-muted">{format.when(row.at, Date.now())}</time>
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
