/**
 * Resume an owner-approved domain move using the host’s public progress.
 * @stability unstable
 * @since 0.0.1
 */
import { type DomainRequest, hostsFor, pendingDomain } from "@envoyos/protocol/Domains"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { GlobeIcon } from "@envoyos/ui/icons"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { domainLink, move } from "../atoms/configuration.ts"
import type { DomainHost, DomainPreview } from "../model/domain.ts"
import { DomainAddresses } from "./DomainAddresses.tsx"
import { DomainDraft, Records } from "./DomainDraft.tsx"

const stages = {
  requested: "Review routes",
  dns: "Connect DNS",
  tls: "Verify HTTPS",
  ready: "Verify owner",
  switching: "Connecting",
  verify: "Confirm this Console",
  confirmed: "Connected",
  rolledBack: "Restored"
}

/** @internal */
export function PreviewDomains({ simulation }: { simulation: DomainPreview }) {
  const [host, setHost] = useState(simulation.host)

  return (
    <DomainSettings
      host={host}
      offline={false}
      simulate={(request, automatic) => setHost(simulation.change(request, automatic))}
    />
  )
}

/** @internal */
export function DomainSettings(
  { host, refresh, offline, simulate }:
    & { host: DomainHost; offline: boolean }
    & ({ refresh: () => void; simulate?: never } | {
      refresh?: never
      simulate: (request: DomainRequest, automatic?: boolean) => void
    })
) {
  const { operator } = useScreen()
  const registry = operator.runtime.registry
  const change = useMutation({ registry, atom: move })
  const link = useMutation({ registry, atom: domainLink })
  const [editing, edit] = useState(false)
  const [waiting, wait] = useState("")
  const [error, report] = useState("")
  const status = host.domainChange
  const pending = pendingDomain(status)
  const receipt = host.history.find((row) => row.id === waiting)
  const busy = offline || !!waiting || host.history[0]?.phase === "running"
  const verify = failureTag(change.result) === "FreshSignInRequired" ||
    failureTag(link.result) === "FreshSignInRequired"

  useEffect(() => {
    if (!waiting || !refresh) return
    if (receipt && receipt.phase !== "running") {
      if (receipt.phase === "failed") report(receipt.message)
      wait("")
      return
    }
    const timer = setInterval(refresh, 2000)
    const timeout = setTimeout(() => {
      wait("")
      refresh()
    }, 90000)
    return () => {
      clearInterval(timer)
      clearTimeout(timeout)
    }
  }, [waiting, receipt?.phase, refresh])

  function submit(payload: DomainRequest, automatic = false) {
    if (simulate) {
      simulate(payload, automatic)
      edit(false)
      return
    }

    wait("sending")
    report("")
    void change.submitExit({ payload }).then((exit) => {
      refresh()
      if (exit._tag === "Success") {
        wait(exit.value.id)
        edit(false)
      } else {
        wait("")
        report("Couldn’t start this step. Refresh the plan and check that your owner password is set.")
      }
    })
  }

  function open() {
    if (!pending) return

    if (simulate) {
      return simulate({ action: "domain", step: "activate", operation: pending.operation, revision: pending.revision })
    }
    report("")
    void link.submitExit({ payload: { operation: pending.operation } }).then((exit) => {
      if (exit._tag !== "Success") return report("The link expired. Check the addresses again.")
      const { host, proof } = exit.value
      if (host === hostsFor(pending.address)[0]) location.assign("https://" + host + "/_envoyos/move#" + proof)
    })
  }

  if (!host.setup) return null

  const decision = (step: "approve" | "cancel" | "check" | "confirm") => {
    if (pending) submit({ action: "domain", operation: pending.operation, revision: pending.revision, step })
  }

  const approval = pending?.automatic && !pending.approved && pending.changes.length > 0

  return (
    <section className="grid min-w-0 gap-5 wrap-anywhere">
      <div className="grid gap-4 rounded-xl border border-hairline bg-panel/40 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-solid/10 text-accent">
              <GlobeIcon size={23} />
            </span>
            <div>
              <h2 className="text-lg font-medium text-ink">{host.domain}</h2>
              <p className="text-xs text-fg-muted">
                {host.setup.routing === "wildcard" ? "Wildcard routing" : "Individual DNS records"}
              </p>
            </div>
          </div>
          {!pending && (
            <Button variant="secondary" disabled={busy} onClick={() => edit(!editing)}>
              {editing ? "Close" : host.domain === "workspace.localhost" ? "Connect domain" : "Change domain"}
            </Button>
          )}
        </div>
        {offline && (
          <p role="status" className="text-warning-fg">The host is offline. These are the last known addresses.</p>
        )}
        {simulate && (
          <p className="text-xs text-fg-muted">Preview simulates DNS and HTTPS checks. Changes stay in this tab.</p>
        )}
        {pending ?
          (
            <>
              <h3 className="font-medium">{stages[pending.stage]}</h3>
              <Records address={pending.address} labels={pending.labels} />
              <p role="status">{pending.message}</p>
              <p className="text-xs text-fg-muted">
                <span className="block">Expires {new Date(pending.expires).toLocaleString()}</span>
                Previous address <code className="select-all">{hostsFor(pending.before)[0]}</code>
              </p>
              {approval && <ul>{pending.changes.map((item) => <li key={item} className="break-all">{item}</li>)}</ul>}
              {(pending.stage === "ready" || pending.stage === "verify") && (
                <p>
                  Confirming signs everyone out and revokes old passkeys, device access and guest invitations. Keep your
                  recovery codes. Reconnect devices and invite guests again after the change.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {pending.stage === "ready" && <Button disabled={busy} onClick={open}>Open new Home</Button>}
                {pending.stage === "verify" ?
                  <Button disabled={busy} onClick={() => decision("confirm")}>Confirm new address</Button> :
                  (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => decision(approval ? "approve" : "check")}
                    >
                      {approval ? "Approve DNS changes" : "Check again"}
                    </Button>
                  )}
                <Button variant="secondary" disabled={busy} onClick={() => decision("cancel")}>
                  Cancel and restore
                </Button>
              </div>
            </>
          ) :
          editing ?
          <DomainDraft host={host} busy={busy} submit={submit} /> :
          status && (
            <>
              <p>{status.message}</p>
              {!simulate && status.stage === "confirmed" && (
                <a className="underline" href={origins("app").account + "?passkeys"}>Add a passkey for this Home</a>
              )}
            </>
          )}
        {verify ?
          (
            <a className="underline" href={origins("app").account + "?destination=console"}>
              Sign in again to continue
            </a>
          ) :
          error && <p role="alert" className="text-warning-fg">{error}</p>}
        {waiting && <p role="status">Waiting for the installation agent…</p>}
      </div>
      <DomainAddresses hosts={host.setup.hosts} apps={host.managed.map((app) => new URL(app.origin).hostname)} />
    </section>
  )
}
