/**
 * Review signed candidates and select when the host may install them.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Request } from "@envoyos/protocol/Agent"
import { UpdatePolicy } from "@envoyos/protocol/Updates"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Schema } from "effect"
import { useState } from "react"
import { humanize } from "../../../lib/records.ts"

import { restoring } from "../model/installation.ts"

type Props = { host: typeof Agent.Type; send: (request: typeof Request.Type) => void; disabled: boolean }

function Mode({ name, value }: { name: string; value: string }) {
  return (
    <NativeSelect name={name} defaultValue={value}>
      {name !== "default" && <option value="">Use default</option>}
      <option value="manual">Ask first</option>
      <option value="pinned">Keep current version</option>
      <option value="patch">Automatic patches</option>
      <option value="stable">Automatic stable releases</option>
      <option value="beta">Include beta releases automatically</option>
    </NativeSelect>
  )
}

/** @internal */
export function AppUpdates({ host, send, disabled }: Props) {
  const [invalid, setInvalid] = useState(false)
  const updates = host.updates
  if (!updates) return <p>Waiting for the first host inventory.</p>
  const { policy, scheduled, items, approval } = updates
  const eligible = items.filter((item) => !item.reason)
  const count = eligible.length
  const held = eligible.some((item) => restoring(host, item.id))
  return (
    <>
      <p>
        <span className="block font-medium">EnvoyOS {updates.platform}</span>
        {updates.at ? "Last checked " + new Date(updates.at).toLocaleString() : "Waiting for a check"}{" "}
        <br />Maintenance starts at {String(policy.hour).padStart(2, "0")}:00 {policy.zone} and lasts one hour.
      </p>
      {host.managed.map((app) => {
        const prior = app.rollback
        if (!prior || app.status !== "active") return null
        return (
          <div key={app.id} className="grid gap-2 rounded-lg border border-hairline p-3">
            <strong>{humanize(app.slug)} {app.version}</strong>
            <p>
              Rolling back keeps current data. If the previous version can’t read it, EnvoyOS restores this release.
            </p>
            <Button
              className="justify-self-start"
              disabled={disabled || app.paused || restoring(host, app.id)}
              onClick={() => send({
                action: "review",
                source: "review:" + prior.digest,
                grants: prior.grants,
                label: new URL(app.origin).hostname.split(".")[0]!
              })}
            >
              Review rollback to {prior.version}
            </Button>
          </div>
        )
      })}
      <details>
        <summary>Schedule and automatic updates</summary>
        <form
          key={JSON.stringify(policy)}
          className="grid gap-3 pt-3"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const mode = form.get("default")
            const next = {
              mode,
              zone: form.get("zone"),
              hour: Number(form.get("hour")),
              frequency: Number(form.get("frequency")),
              overrides: host.managed.flatMap(({ slug }) => {
                const chosen = form.get("mode." + slug)
                const repository = String(form.get("repo." + slug) ?? "").trim()
                return chosen || repository ? [{ slug, mode: chosen || mode, repository }] : []
              })
            }
            if (!Schema.is(UpdatePolicy)(next)) return setInvalid(true)
            setInvalid(false)
            send({ action: "policy", policy: next })
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1">
              Default<Mode name="default" value={policy.mode} />
            </label>
            <label>
              Time zone<Input name="zone" required defaultValue={policy.zone} placeholder="Asia/Kolkata" />
            </label>
            <label>
              Hour (0–23)<Input
                name="hour"
                type="number"
                min={0}
                max={23}
                required
                defaultValue={String(policy.hour)}
              />
            </label>
            <label className="grid gap-1">
              Check every<NativeSelect
                name="frequency"
                defaultValue={policy.frequency}
              >
                {[1, 6, 12, 24].map((n) => <option key={n} value={n}>{n} {n === 1 ? "hour" : "hours"}</option>)}
              </NativeSelect>
            </label>
          </div>
          {host.managed.map(({ slug }) => {
            const override = policy.overrides.find((row) => row.slug === slug)
            return (
              <div className="flex flex-wrap items-end gap-3" key={slug}>
                <label className="grid gap-1">
                  {humanize(slug)}
                  <Mode name={"mode." + slug} value={override?.mode ?? ""} />
                </label>
                <label>
                  Public GitHub repository<Input
                    name={"repo." + slug}
                    placeholder={slug === "tide" ? "envoyos/tide" : "owner/repository"}
                    defaultValue={override?.repository ?? ""}
                  />
                </label>
              </div>
            )
          })}
          <p>
            Automatic updates run one at a time. Permission or configuration changes need review. Saving clears the
            current schedule and requests a new check.
          </p>
          {invalid && <p role="alert">Check the time zone, hour and owner/repository names.</p>}
          <Button className="justify-self-start" type="submit" disabled={disabled}>Save update policy</Button>
        </form>
      </details>
      {updates.errors.map((message) => <p role="alert" key={message}>{message}</p>)}
      {items.map((item) => {
        const app = host.managed.find((row) => row.id === item.id)
        return (
          <div className="grid gap-1 border-t pt-3" key={item.id}>
            <strong>{humanize(item.slug)} {item.current} → {item.version}</strong>
            <span>
              <span className="block text-xs text-fg-muted wrap-anywhere">{item.source}</span>
              {item.reason || (updates.paused.includes(item.digest)
                ? "Paused after failure"
                : item.automatic
                ? "Automatic"
                : "Ready for approval")}
            </span>
            {item.minimum && (
              <p>Requires EnvoyOS {item.minimum}{item.maximum ? " through " + item.maximum : " or later"}</p>
            )}
            {!!item.required.length && (
              <p>
                <span className="font-medium">New permissions</span> {item.required.join(", ")}
              </p>
            )}
            {!!item.removed.length && (
              <p>
                <span className="font-medium">Removed permissions</span> {item.removed.join(", ")}
              </p>
            )}
            {item.notes && <p className="whitespace-pre-wrap break-words">{item.notes}</p>}
            {app && (
              <Button
                className="justify-self-start"
                variant="ghost"
                disabled={disabled || scheduled || restoring(host, item.id)}
                onClick={() =>
                  send({
                    action: "review",
                    label: new URL(app.origin).hostname.split(".")[0],
                    source: "update:" + item.digest,
                    grants: item.grants
                  })}
              >
                Review {item.slug}
              </Button>
            )}
          </div>
        )
      })}
      {held && <p role="status">Finish application recovery in Applications before updating these apps.</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={disabled || scheduled} onClick={() => send({ action: "scan" })}>Check app updates</Button>
        {scheduled ?
          <Button disabled={disabled} onClick={() => send({ action: "unschedule" })}>Cancel scheduled updates</Button> :
          count > 0 && (
            <>
              <Button
                disabled={disabled || held}
                onClick={() => send({ action: "updates", approval, scheduled: false })}
              >
                Install {count} eligible now
              </Button>
              <Button
                disabled={disabled || held}
                onClick={() => send({ action: "updates", approval, scheduled: true })}
              >
                Schedule {count} for maintenance
              </Button>
            </>
          )}
      </div>
    </>
  )
}
