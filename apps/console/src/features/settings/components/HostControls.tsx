/**
 * Review settings against the applied revision and track the host receipt.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import type {
  ConfigurationEdit,
  ConfigurationPlan,
  ConfigurationRequest,
  HostProviders
} from "@envoyos/protocol/HostProviders"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { type ReactNode, useEffect, useState } from "react"

import { ChangeHistory } from "./ChangeHistory.tsx"
import { RuntimeForm } from "./RuntimeForm.tsx"
import { ServiceLimits } from "./ServiceLimits.tsx"
import { type Reviewing, type ReviewWords, SettingsReview } from "./SettingsReview.tsx"

type Edit = typeof ConfigurationEdit.Type
type Plan = typeof ConfigurationPlan.Type
type Request = typeof ConfigurationRequest.Type

/**
 * What a screen needs to change the server's settings through the review.
 * @internal
 */
export interface HostChanges {
  readonly status: typeof HostProviders.Type
  readonly disabled: boolean
  readonly inspect: (edit: Edit, words?: ReviewWords) => void
}

type Props = {
  status: typeof HostProviders.Type
  /** Draws the services and places Advanced, which then holds the service limits instead of the runtime form. */
  services: ((changes: HostChanges, advanced: ReactNode) => ReactNode) | undefined
  host: typeof Agent.Type
  offline: boolean
  refresh: () => void
  plan: (edit: Edit, receive: (plan?: Plan) => void) => void
  submit: (request: Request, complete: (accepted: boolean) => void) => void
}

// The revision each form's draft was started at, kept apart from the values so a newer revision can show the stale
// banner without losing the edit.
type Drafts = { readonly runtime?: number | undefined; readonly services?: number | undefined }

const outcomes = {
  running: "Applying your changes",
  failed: "Couldn’t apply your changes",
  complete: "Changes applied"
}
const tones = { running: "info", failed: "danger", complete: "success" } as const

// How long the host may take to record a request before Console stops waiting for it.
const confirmMillis = 90_000

/**
 * Edits the host's settings as drafts, reviews them against the applied revision and tracks the host receipt.
 * @internal
 */
export function HostControls({ status, services, host, offline, refresh, plan, submit }: Props) {
  const { revision, history = [] } = status

  const [drafts, setDrafts] = useState<Drafts>({})
  const [reviewing, show] = useState<Reviewing>()
  const [busy, wait] = useState(false)
  const [error, report] = useState("")
  const [pending, track] = useState<{ id: string; at: number }>()
  // Older receipts stay in the change history, so a failure from an earlier visit is not announced again.
  const [opened] = useState(host.at)

  const receipt = host.history.find((item) =>
    pending
      ? item.id === pending.id
      // The setup saves in batches and shows the outcome in its own step.
      : item.action.startsWith("configuration ") && item.action !== "configuration batch" && item.at >= opened
  )
  const running = host.history[0]?.phase === "running"
  const missing = pending && !receipt && host.at - pending.at > confirmMillis
  const disabled = busy || offline || running || (!!pending && !receipt && !missing)
  const edited = (form: keyof Drafts) =>
    setDrafts((open) => open[form] === undefined ? { ...open, [form]: revision } : open)
  const discard = (form: keyof Drafts) => setDrafts((open) => ({ ...open, [form]: undefined }))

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

  function inspect(edit: Edit, words: ReviewWords = {}, operation: string = crypto.randomUUID()) {
    wait(true)
    report("")
    show({ ...words, edit, operation })

    plan(edit, (proposal) => {
      wait(false)
      if (!proposal) report("Couldn’t check this change. Look at the values, then try again.")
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
        report("The server didn’t confirm this change. Check the change history before you try again.")
        show((open) => {
          if (open?.operation !== operation) return open

          const { proposal: _stale, ...asked } = open

          return asked
        })

        return
      }

      track({ id: operation, at: host.at })
      show(undefined)
    })
  }

  const notices = (
    <>
      {offline && (
        <Alert
          announce
          tone="warning"
          action={<Button size="sm" variant="secondary" onClick={refresh}>Retry</Button>}
        >
          The server is not answering. These are its last known settings.
        </Alert>
      )}
      {pending && !receipt && (
        <Alert announce tone={missing ? "warning" : "info"}>
          {missing
            ? "The server hasn’t confirmed this change. Check the change history before you try again."
            : "Waiting for the server…"}
        </Alert>
      )}
      {receipt && <Alert announce tone={tones[receipt.phase]} title={outcomes[receipt.phase]}>{receipt.message}</Alert>}
      {status.drift && (
        <Alert
          announce
          tone="warning"
          title="The settings file was edited on the server"
          action={revision > 0 && (
            <Button
              size="sm"
              variant="secondary"
              disabled={disabled}
              onClick={() => inspect({ action: "reconcile", revision })}
            >
              Restore
            </Button>
          )}
        >
          {revision > 0
            ? "Restore the settings saved here before you change anything."
            : "Restore the server from its recovery kit."}
        </Alert>
      )}
    </>
  )

  const changes = (
    <ChangeHistory
      history={history}
      disabled={disabled || !!status.drift}
      undo={() => inspect({ action: "rollback", revision })}
    />
  )

  const advanced = (
    <Disclosure label="Advanced">
      <div className="grid gap-6">
        {!status.drift && (services ?
          (
            <ServiceLimits
              status={status}
              disabled={disabled}
              draft={drafts.services}
              edited={() => edited("services")}
              discard={() => discard("services")}
              compare={() => setDrafts({ ...drafts, services: revision })}
              review={(edit) => inspect(edit)}
            />
          ) :
          (
            <RuntimeForm
              status={status}
              disabled={disabled}
              draft={drafts.runtime}
              edited={() => edited("runtime")}
              discard={() => discard("runtime")}
              compare={() => setDrafts({ ...drafts, runtime: revision })}
              review={(edit) => inspect(edit)}
            />
          ))}
        {changes}
      </div>
    </Disclosure>
  )

  return (
    <section className="grid min-w-0 gap-6 wrap-anywhere">
      {notices}
      {services ? services({ status, disabled: disabled || !!status.drift, inspect }, advanced) : advanced}
      {reviewing && (
        <SettingsReview
          reviewing={reviewing}
          status={status}
          busy={busy}
          disabled={disabled}
          offline={offline}
          error={error}
          close={() => show(undefined)}
          retry={() => {
            const { edit, operation, proposal: _stale, ...words } = reviewing
            inspect({ ...edit, revision }, words, operation)
          }}
          confirm={confirm}
        />
      )}
    </section>
  )
}
