/**
 * Keep editable secrets in the form until submission. Resume the host's redacted operation after a reload.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import {
  type Address,
  type DomainRequest,
  hostsFor,
  pendingDomain,
  problem,
  recordsFor
} from "@envoyos/protocol/Domains"
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { domainLink, move } from "../atoms/configuration.ts"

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

function Records({ address, labels }: { address: Address; labels: ReadonlyArray<string> }) {
  const names = hostsFor(address, labels)
  return (
    <div className="grid gap-2 text-xs">
      <h4 className="font-medium text-ink">DNS records</h4>
      <div className="overflow-x-auto rounded-lg border border-hairline">
        <table className="w-full text-left">
          <thead className="text-fg-muted">
            <tr>
              <th className="p-2">Name</th>
              <th>Type</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {recordsFor(address, labels).map((record) => (
              <tr key={record.name} className="border-t border-hairline">
                <td className="p-2">{record.name}</td>
                <td className="pr-3">{record.type}</td>
                <td className="pr-2">{record.content}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="break-words">
        HTTPS is required for {names.join(", ")}
        {address.wildcard ? " and a random wildcard name" : ""}.
      </p>
      {address.transport === "managed" ?
        <p>Allow inbound TCP on 80 and 443. EnvoyOS requests and renews certificates.</p> :
        (
          <p>
            Forward these names to{" "}
            {address.transport === "tunnel" ? "http://edge:8080" : "the EnvoyOS edge on port 8080"}{" "}
            and preserve the Host header. Check automatic certificate renewal at your provider.
          </p>
        )}
      <div className="grid gap-1">
        <span className="font-medium">Google OAuth callback</span>
        <code className="select-all wrap-anywhere">https://api.{address.domain}/integrations/google/callback</code>
      </div>
      <p>Add the callback before switching. Update webhook URLs, MCP clients and app bookmarks after confirmation.</p>
    </div>
  )
}

type Host = typeof Agent.Type

function Draft({ host, busy, submit }: { host: Host; busy: boolean; submit: (request: DomainRequest) => void }) {
  const [domain, setDomain] = useState("")
  const [subdomain, setSubdomain] = useState(false)
  const [wildcard, setWildcard] = useState(false)
  const [automatic, setAutomatic] = useState(false)
  const [target, setTarget] = useState("")
  const [bind, setBind] = useState("")
  const [transport, setTransport] = useState<Address["transport"]>(
    host.setup?.method === "portable" ? "managed" : "proxy"
  )
  const [review, setReview] = useState(false)
  const current = host.setup!.hosts[0]!
  const before = {
    domain: host.domain,
    subdomain: current !== host.domain,
    wildcard: host.setup?.routing === "wildcard",
    target: "existing",
    transport
  }
  const address = {
    domain: domain.trim().toLowerCase(),
    target: target.trim().toLowerCase(),
    transport,
    subdomain,
    wildcard,
    ...(transport === "managed" && bind ? { bind: bind.trim() } : {})
  }
  const labels = host.managed.map((app) => new URL(app.origin).hostname.split(".")[0]!)
  const issue = problem(before, address, labels)
  const cloudflare = automatic && address.domain !== before.domain
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (issue || busy) return
        if (!review) return setReview(true)
        const form = new FormData(event.currentTarget)
        const value = (key: string) => String(form.get(key) ?? "").trim()
        submit({
          action: "domain",
          step: "stage",
          operation: crypto.randomUUID(),
          address,
          current,
          labels,
          ...(cloudflare ? { cloudflare: { zone: value("zone"), token: value("token") } } : {}),
          ...(transport === "tunnel" ? { connector: value("connector") } : {})
        })
        event.currentTarget.reset()
        setReview(false)
      }}
    >
      {!review ?
        (
          <>
            <label className="grid gap-1">
              Domain<Input
                required
                placeholder="example.com"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-2">
              <Checkbox checked={subdomain} onCheckedChange={(checked) => setSubdomain(checked === true)} />{" "}
              Use home.{domain || "example.com"} instead of the root
            </label>
            <label className="grid gap-1">
              Connection
              <NativeSelect
                value={transport}
                onChange={(event) => {
                  const value = event.target.value as Address["transport"]
                  setTransport(value)
                  if (value === "managed") {
                    setWildcard(false)
                  }
                }}
              >
                {host.setup?.method === "portable" && <option value="managed">Managed HTTPS</option>}
                <option value="proxy">Existing HTTPS proxy</option>
                <option value="tunnel">Cloudflare Tunnel</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1">
              {transport === "tunnel" ? "Tunnel DNS target" : "DNS target"}
              <Input
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={transport === "tunnel" ? "UUID.cfargotunnel.com" : "Server IP or proxy hostname"}
              />
            </label>
            {transport === "managed" && (
              <label className="grid gap-1">
                Server IPv4 if different from the DNS target
                <Input value={bind} onChange={(e) => setBind(e.target.value)} placeholder="Same as DNS target" />
              </label>
            )}
            {transport !== "managed" && (
              <label className="flex items-center gap-2">
                <Checkbox checked={wildcard} onCheckedChange={(checked) => setWildcard(checked === true)} />{" "}
                Use a wildcard record and certificate
              </label>
            )}
            {address.domain !== before.domain && (
              <label className="flex items-center gap-2">
                <Checkbox checked={automatic} onCheckedChange={(checked) => setAutomatic(checked === true)} />{" "}
                Manage DNS with Cloudflare
              </label>
            )}
            {domain && target && issue && <p role="alert" className="text-warning-fg">{issue}</p>}
            <Button type="submit" disabled={!!issue || busy}>Review addresses</Button>
          </>
        ) :
        (
          <>
            <Records address={address} labels={labels} />
            {cloudflare && (
              <>
                <p>
                  Use a token with DNS Edit for this zone only. You’ll review any changes before EnvoyOS writes them.
                </p>
                <label>
                  Zone ID<Input name="zone" required pattern="[a-f0-9]{32}" />
                </label>
                <label>
                  DNS token<Input type="password" name="token" autoComplete="off" required />
                </label>
              </>
            )}
            {transport === "tunnel" && (
              <label>
                Connector token for your remotely managed tunnel<Input
                  type="password"
                  name="connector"
                  required
                  autoComplete="off"
                />
              </label>
            )}
            <p>
              You can return to Settings during verification. The move expires after 24 hours.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setReview(false)}>Back</Button>
              <Button type="submit" disabled={busy || !!issue}>
                {cloudflare ? "Preview DNS changes" : "Start verification"}
              </Button>
            </div>
          </>
        )}
    </form>
  )
}

/** @internal */
export function DomainSettings({ host, refresh, offline }: { host: Host; refresh: () => void; offline: boolean }) {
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
    if (!waiting) return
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

  function submit(payload: DomainRequest) {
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
    <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4 text-sm wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-medium text-ink">Workspace domain</h2>
          <p className="break-all text-xs text-fg-muted">https://{host.setup.hosts[0]}</p>
        </div>
        {!pending && (
          <Button variant="secondary" disabled={busy} onClick={() => edit(!editing)}>
            {editing ? "Close" : host.domain === "workspace.localhost" ? "Connect domain" : "Change domain"}
          </Button>
        )}
      </div>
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
                  <Button variant="secondary" disabled={busy} onClick={() => decision(approval ? "approve" : "check")}>
                    {approval ? "Approve DNS changes" : "Check again"}
                  </Button>
                )}
              <Button variant="secondary" disabled={busy} onClick={() => decision("cancel")}>Cancel and restore</Button>
            </div>
          </>
        ) :
        editing ?
        <Draft host={host} busy={busy} submit={submit} /> :
        status && (
          <>
            <p>{status.message}</p>
            {status.stage === "confirmed" && (
              <a className="underline" href={origins("app").account + "?passkeys"}>Add a passkey for this Home</a>
            )}
          </>
        )}
      {verify ?
        <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again to continue</a> :
        error && <p role="alert" className="text-warning-fg">{error}</p>}
      {waiting && <p role="status">Waiting for the installation agent…</p>}
    </section>
  )
}
