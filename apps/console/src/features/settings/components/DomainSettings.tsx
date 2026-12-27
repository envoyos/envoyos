/**
 * Resume an owner-approved domain move using the host’s public progress.
 * @stability unstable
 * @since 0.0.1
 */
import { type DomainRequest, hostsFor, pendingDomain } from "@envoyos/protocol/Domains"
import { origins } from "@envoyos/react/Branding"
import { Alert } from "@envoyos/ui/alert"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { GlobeIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage, failureTag } from "../../../lib/failureMessage.ts"
import { hostPickupMillis } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { domainLink, submitDomainStep } from "../atoms/host.ts"
import { type DomainHost, workspaceAddresses } from "../model/domain.ts"
import { DomainAddresses } from "./DomainAddresses.tsx"
import { DomainDraft } from "./DomainDraft.tsx"
import { DomainMove } from "./DomainMove.tsx"

/**
 * The host's current domain and the progress of a domain move, with the next step the owner can take.
 * @internal
 */
export function DomainSettings(
  { host, refresh, offline }: { host: DomainHost; refresh: () => void; offline: boolean }
) {
  const change = useWrite(submitDomainStep)
  const link = useWrite(domainLink)
  const [editing, edit] = useState(false)
  const [queued, queue] = useState<{ readonly id: string; readonly checkedAt: number }>()
  const [sending, send] = useState(false)
  const [error, report] = useState("")

  const status = host.domainChange
  const pending = pendingDomain(status)
  const receipt = queued && host.history.find((row) => row.id === queued.id)
  // The server clock bounds the wait, so a host that never records the request releases the controls.
  const waiting = !!queued && (!receipt || receipt.phase === "running") &&
    (host.checkedAt ?? 0) - queued.checkedAt < hostPickupMillis
  const busy = offline || sending || waiting || host.history[0]?.phase === "running"
  const failure = receipt?.phase === "failed" ? receipt.message : error
  const verify = failureTag(change.result) === "FreshSignInRequired" ||
    failureTag(link.result) === "FreshSignInRequired"

  function submit(payload: DomainRequest): Promise<boolean> {
    send(true)
    report("")

    return change.submit(payload).then((exit) => {
      send(false)
      refresh()
      if (exit._tag !== "Success") {
        report(
          failureMessage(AsyncResult.fromExit(exit)) ?? "Couldn’t start this step. Reload the page, then try again."
        )

        return false
      }
      queue({ id: exit.value.id, checkedAt: host.checkedAt ?? 0 })
      edit(false)

      return true
    })
  }

  function open() {
    if (!pending) return

    report("")
    void link.submit({ operation: pending.operation }).then((exit) => {
      if (exit._tag !== "Success") {
        return report(
          failureMessage(AsyncResult.fromExit(exit)) ??
            "Couldn’t open the new Home. Check your connection and try again."
        )
      }
      const { host, proof } = exit.value
      if (host !== hostsFor(pending.address)[0]) {
        return report("The new address doesn’t match this move. Check the domain, then try again.")
      }
      location.assign("https://" + host + "/_envoyos/move#" + proof)
    })
  }

  if (!host.setup) return null

  const notice = verify ?
    (
      <a className="underline" href={origins("app").account + "?destination=console"}>
        Sign in again to continue
      </a>
    ) :
    failure && <Alert announce tone="danger">{failure}</Alert>

  return (
    <section className="grid min-w-0 gap-6 wrap-anywhere">
      {waiting && <HostRequestPolling />}
      {offline && (
        <Alert announce tone="warning">The server is not answering. These are its last known addresses.</Alert>
      )}
      <SettingsList>
        <SettingsRow
          className="flex-nowrap"
          icon={<GlobeIcon />}
          title={<span className="text-sm text-ink">{host.domain}</span>}
          hint={host.setup.routing === "wildcard"
            ? "One DNS record covers every app"
            : "Each app has its own DNS record"}
        >
          {!pending && (
            <Button variant="secondary" disabled={busy} onClick={() => edit(true)}>
              {host.domain === "workspace.localhost" ? "Connect domain" : "Change domain"}
            </Button>
          )}
        </SettingsRow>
      </SettingsList>
      {pending && (
        <DomainMove
          move={pending}
          busy={busy}
          notice={notice}
          open={open}
          decide={(step) =>
            void submit({ action: "domain", operation: pending.operation, revision: pending.revision, step })}
        />
      )}
      {!pending && status && (
        <Alert
          tone={status.stage === "confirmed" ? "success" : "neutral"}
          action={status.stage === "confirmed" && (
            <a
              className={buttonVariants({ size: "sm", variant: "secondary" })}
              href={origins("app").account + "?passkeys"}
            >
              Add a passkey
            </a>
          )}
        >
          {status.message}
        </Alert>
      )}
      {!pending && !editing && notice}
      {waiting && !pending && <p role="status" className="px-1 text-xs text-fg-muted">Waiting for the server…</p>}
      <DomainAddresses
        workspace={workspaceAddresses(host)}
        apps={host.managed.map((app) => new URL(app.origin).hostname)}
      />
      {editing && !pending && (
        <DomainDraft
          host={host}
          setup={host.setup}
          busy={busy}
          notice={notice}
          submit={submit}
          close={() => edit(false)}
        />
      )}
    </section>
  )
}
