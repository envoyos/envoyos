/**
 * Display the signed plan separately from the request that changes the host.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, DeploymentRequest, Managed, Request, Review } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import { useMutation } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { hostQuery } from "../atoms/installations.ts"
import { restoring } from "../model/installation.ts"
import { AppPoints } from "./AppPoints.tsx"
import { AppUpdates } from "./AppUpdates.tsx"
import { HostHealth } from "./HostHealth.tsx"
import { ProviderSettings } from "./ProviderSettings.tsx"

type App = typeof Managed.Type
type Plan = typeof Review.Type
type Command = typeof Request.Type
type Send = (request: Command) => void
type Operation = Exclude<typeof DeploymentRequest.Type["action"], "apply" | "review">
const labels = {
  start: "Start",
  stop: "Stop",
  restart: "Restart",
  repair: "Repair",
  enable: "Enable",
  disable: "Disable",
  remove: "Uninstall",
  purge: "Delete permanently",
  configure: "Save settings",
  export: "Export database"
}

function Settings({ fields, configured }: { fields: App["fields"]; configured: ReadonlyArray<string> }) {
  return fields.map((field) => {
    const options = field.kind === "boolean" ? ["true", "false"] : field.choices
    const set = configured.includes(field.key)
    const placeholder = set
      ? "Leave blank to keep current value"
      : field.kind === "extension-origin"
      ? "chrome-extension://…"
      : field.kind === "duration"
      ? "30s"
      : field.kind
    return (
      <div className="grid gap-1" key={field.key}>
        <label className="grid gap-1">
          {field.label}
          {field.required ? " (required)" : ""}
          {options ?
            (
              <select className="rounded border p-2" name={field.key} required={field.required && !set}>
                <option value="">{placeholder}</option>
                {options.map((choice) => <option key={choice}>{choice}</option>)}
              </select>
            ) :
            (
              <Input
                name={field.key}
                type={field.kind === "secret" ? "password" : field.kind === "url" ? "url" : "text"}
                autoComplete="off"
                maxLength={4096}
                required={field.required && !set}
                placeholder={placeholder}
              />
            )}
        </label>
        {set && !field.required && (
          <label>
            <input type="checkbox" name={"clear." + field.key} /> Clear saved value
          </label>
        )}
      </div>
    )
  })
}

function settings(form: FormData, fields: App["fields"]) {
  const values: Record<string, string> = {}
  for (const { key } of fields) {
    const value = form.get(key)
    if (form.has("clear." + key)) values[key] = ""
    else if (typeof value === "string" && value) values[key] = value
  }
  return values
}

function Controls({ app, send, disabled }: { app: App; send: Send; disabled: boolean }) {
  const { operator } = useScreen()
  const [action, choose] = useState<Operation>()
  const { id, slug, revision, status } = app
  const actions: Array<Operation> = status === "removed"
    ? ["export", "purge"]
    : status === "disabled"
    ? ["enable", "export", "remove"]
    : status === "active"
    ? [
      ...app.running ? ["stop", "restart"] as const : ["start"] as const,
      "repair",
      ...app.fields.length ? ["configure"] as const : [],
      "export",
      "disable"
    ]
    : []
  return (
    <div className="grid gap-2 border-t pt-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <strong>{slug} · {app.version}</strong>
        <span>{status === "active" ? (app.running ? "Running" : "Stopped") : status}</span>
        <span className="text-fg-muted">
          {app.static ? "Public static files" : (app.databaseBytes / 1048576).toFixed(1) + " MiB database"}
          {app.cpu && " · " + app.cpu + " CPU · " + app.memory + " RAM"}
        </span>
        {app.running && <a className="underline" href={app.origin} target="_blank" rel="noreferrer">Open app</a>}
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.filter((item) => !app.static || item !== "export").map((item) => (
          <Button key={item} size="sm" variant="secondary" disabled={disabled} onClick={() => choose(item)}>
            {item === "configure" ? "Settings" : labels[item]}
          </Button>
        ))}
        {app.exportUntil > Date.now() && (
          <a className="self-center underline" href={operator.origin + "/system/installations/" + id + "/export"}>
            Download database
          </a>
        )}
      </div>
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open) choose(undefined)
        }}
      >
        {action && (
          <DialogContent>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (disabled) return

                const form = new FormData(event.currentTarget)
                const target = { id, slug, revision }
                if (action === "purge") {
                  if (form.get("confirm") !== slug) return
                  send({ ...target, action, confirm: slug })
                } else if (action === "configure") send({ ...target, action, settings: settings(form, app.fields) })
                else send({ ...target, action })
                choose(undefined)
              }}
            >
              <DialogHeader>
                <DialogTitle>{labels[action]} · {slug}</DialogTitle>
              </DialogHeader>
              <DialogBody>
                <div className="grid gap-3 text-sm">
                  {action === "purge" ?
                    (
                      <label>
                        {"This permanently deletes " +
                          (app.static ? "the host files." : "the app database and host files.")} Type {slug}{" "}
                        to confirm.<Input name="confirm" required pattern={slug} />
                      </label>
                    ) :
                    action === "configure" ?
                    <Settings fields={app.fields} configured={app.configured} /> :
                    action === "remove" ?
                    app.static
                      ? "Remove the static site from the edge."
                      : "Remove the container and keep its database for reinstall or export." :
                    action === "disable" ?
                    app.static
                      ? "Stop serving the static site."
                      : "Revoke access, stop the app and remove its route. The database stays in place." :
                    action === "export" ?
                    "Create a private database download for 15 minutes. Stored files are separate." :
                    action === "repair"
                    ? "Pull the approved image again and check the route and health."
                    : app.origin}
                </div>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => choose(undefined)}>Cancel</Button>
                <Button type="submit" disabled={disabled}>{labels[action]}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

function Approval(
  { plan, send, configured, source, disabled }: {
    plan: Plan
    send: Send
    configured: ReadonlyArray<string>
    source: string
    disabled: boolean
  }
) {
  const [grants, setGrants] = useState(plan.optional.filter((key) => plan.grants.includes(key)))
  const changed = plan.optional.some((key) => grants.includes(key) !== plan.grants.includes(key))
  return (
    <form
      className="grid min-w-0 gap-3 border-t pt-3 wrap-anywhere"
      onSubmit={(event) => {
        event.preventDefault()
        if (disabled) return

        if (changed) {
          if (source) send({ action: "review", source, grants, label: new URL(plan.origin).hostname.split(".")[0] })
          return
        }
        const form = new FormData(event.currentTarget)
        if (!plan.official && form.get("publisher") !== plan.publisher) return
        send({
          action: "apply",
          approval: plan.approval,
          publisher: plan.publisher,
          settings: settings(form, plan.fields)
        })
      }}
    >
      <strong>
        {plan.name} · {plan.version} · {plan.official ? "Verified catalog publisher" : "Private publisher"}
      </strong>
      <p>{plan.description}</p>
      <p>
        {plan.origin} · {plan.connections === 0
          ? "Public static site. Anyone with the URL can access it. No app server or database."
          : "1 CPU · 512 MiB RAM · Isolated database on shared PostgreSQL"}
      </p>
      <p>Route this hostname to the EnvoyOS edge before applying. The host checks HTTPS before activation.</p>
      <div className="font-mono text-xs text-fg-muted">
        Publisher {plan.publisher}
        <br />
        {plan.image}
      </div>
      <p>Required permissions · {plan.required.join(", ") || "None"}</p>
      {plan.optional.map((key) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={grants.includes(key)}
            onChange={(event) =>
              setGrants(event.target.checked ? [...grants, key] : grants.filter((item) => item !== key))}
          />{" "}
          {key} (optional)
        </label>
      ))}
      {!!plan.connections && <p>Runtime pool · {plan.connections} PostgreSQL connections</p>}
      {plan.update && <p>Current permissions · {plan.previous.join(", ") || "None"}</p>}
      {changed ? !source && <p>Import the release again to change permissions.</p> : (
        <>
          {!plan.official && (
            <label>
              Verify the publisher independently and enter its fingerprint<Input
                required
                name="publisher"
                pattern={plan.publisher}
              />
            </label>
          )}
          <Settings fields={plan.fields} configured={configured} />
        </>
      )}
      <Button type="submit" className="justify-self-start" disabled={disabled || (changed && !source)}>
        {changed ? "Review permissions" : plan.update ? "Approve and redeploy" : "Approve and install"}
      </Button>
    </form>
  )
}

function Host({ host, refresh, updatesOnly }: { updatesOnly: boolean; host: typeof Agent.Type; refresh: () => void }) {
  const { operator, view } = useScreen()
  const { submitExit, result } = useMutation(operator.command("manageHost"))
  const [pending, setPending] = useState("")
  const [error, setError] = useState("")
  const [source, setSource] = useState("")
  const [label, setLabel] = useState("")
  const latest = host.history[0]
  const receipt = host.history.find((item) => item.id === pending)
  const busy = result.waiting || !!pending || latest?.phase === "running"
  const offline = Date.now() - host.at > 90000
  useEffect(() => {
    const timer = setInterval(refresh, busy ? 2000 : 20000)
    return () => clearInterval(timer)
  }, [busy, refresh])
  useEffect(() => {
    if (!receipt || receipt.phase === "running") return
    setPending("")
    operator.list(view).invalidate()
  }, [receipt, operator, view])
  const send: Send = (request) => {
    setError("")
    if (request.action === "review") setSource(request.source)
    void submitExit({ row: request, key: crypto.randomUUID(), value: "" }).then((exit) => {
      if (exit._tag === "Failure" || !exit.value || typeof exit.value !== "object" || !("id" in exit.value)) {
        setError("Couldn’t queue this request. Refresh, check the host and sign in again if needed.")
        return
      }
      setPending(String(exit.value.id))
      refresh()
    })
  }
  const plan = host.review
  const disabled = busy || offline
  return (
    <section className="mx-4 my-4 grid min-w-0 gap-3 rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{updatesOnly ? "Application updates" : "Application host"}</h2>
        <span className="text-xs text-fg-muted">
          {host.capacity} PostgreSQL slots available · Two migration slots already reserved for all apps
        </span>
      </div>
      {host.inspectionErrors?.map((message) => <p key={message} role="alert">{message}</p>)}
      {offline && <p role="alert">Host heartbeat overdue. Check the agent.</p>}
      {updatesOnly ? <AppUpdates host={host} send={send} disabled={disabled} /> : (
        <>
          {host.kit && (
            <p role="status">
              {host.kit.required
                ? "Save a new encrypted recovery kit and matching database backup."
                : "Kit generated " + new Date(host.kit.savedAt).toLocaleString() + ". Keep a copy off this server."}
            </p>
          )}
          <HostHealth host={host} send={send} disabled={disabled} />
          <AppPoints host={host} send={send} disabled={disabled} />
          <ProviderSettings host={host} send={send} disabled={disabled} />
          {host.managed.map((app) => (
            <Controls key={app.id} app={app} send={send} disabled={disabled || restoring(host, app.id)} />
          ))}
          <div className="flex flex-wrap items-end gap-3 border-t pt-3">
            <label className="grid gap-1">
              Subdomain<Input
                placeholder="Use app name"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </label>
            {host.catalog.map((item) => (
              <Button
                key={item.slug}
                disabled={disabled ||
                  !!host.restores?.some((row) => row.slug === item.slug && restoreActive(row.stage))}
                onClick={() => send({ action: "review", source: item.slug, grants: [], label })}
              >
                Review {item.name} {item.version}
              </Button>
            ))}
            <label className="grid gap-1">
              Import signed release<Input
                className="max-w-64"
                type="file"
                accept=".json"
                disabled={disabled}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ""
                  if (!file) {
                    return
                  }
                  if (file.size > 150000) return setError("Choose a signed release under 150 kB.")
                  void file.text().then((source) => send({ action: "review", source, label, grants: [] })).catch(() =>
                    setError("Couldn’t read this release.")
                  )
                }}
              />
            </label>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {latest && <p role="status">{latest.action} · {latest.message}</p>}
      {plan && plan.expires > Date.now() && (
        <Approval
          key={plan.approval}
          plan={plan}
          send={send}
          disabled={disabled || restoring(host, plan.id)}
          source={source || (plan.official ? "tide" : "")}
          configured={host.managed.find((item) => item.id === plan.id)?.configured ?? []}
        />
      )}
      {!!host.history.length && (
        <details>
          <summary>Operation history</summary>
          {host.history.map((row) => (
            <p key={row.id}>{new Date(row.at).toLocaleString()} · {row.action} · {row.phase} · {row.message}</p>
          ))}
        </details>
      )}
    </section>
  )
}

/** @internal */
export function ApplicationHost({ updatesOnly = false }: { updatesOnly?: boolean } = {}) {
  const result = useAtomValue(hostQuery)
  const refresh = useAtomRefresh(hostQuery)
  if (result._tag === "Failure") {
    return <Button variant="ghost" onClick={() => refresh()}>Retry application host</Button>
  }
  if (result._tag !== "Success" || !result.value) return null
  return <Host updatesOnly={updatesOnly} host={result.value} refresh={refresh} />
}
