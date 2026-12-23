/**
 * Display the signed plan separately from the request that changes the host.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostStatus, Managed, Request, Review } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { Skeleton } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { useRouteContext } from "@tanstack/react-router"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { applicationsAtom } from "../atoms/applications.ts"
import { hostStatusAtom, manageHost } from "../atoms/host.ts"
import { type HostAction, hostActionDescriptions, hostActionLabels } from "../model/hostActions.ts"
import { restoring, runtimeState } from "../model/installation.ts"
import { slugConfirmForm } from "../model/slugConfirmForm.ts"
import { SettingsForm } from "./ApplicationSettings.tsx"
import { linkLabel } from "./AppLinks.tsx"
import { AppPoints } from "./AppPoints.tsx"
import { AppUpdates } from "./AppUpdates.tsx"
import { HostHealth } from "./HostHealth.tsx"
import { HostRequestPolling } from "./HostRequestPolling.tsx"
import { linkTerms, TrustReview } from "./TrustReview.tsx"

type App = typeof Managed.Type
type Plan = typeof Review.Type
type Command = typeof Request.Type
type Send = (request: Command) => void
function ActionDialog({ app, action, send, disabled, close }: {
  app: App
  action: HostAction
  send: Send
  disabled: boolean
  close: () => void
}) {
  const { id, slug, revision } = app
  const target = { id, slug, revision }
  const purge = useForm({
    defaultValues: { confirm: "" },
    validators: action === "purge" ? { onChange: Schema.toStandardSchemaV1(slugConfirmForm(slug)) } : {},
    onSubmit: () => {
      if (disabled) return

      if (action === "purge") send({ ...target, action, confirm: slug })
      else if (action !== "configure") send({ ...target, action })
      close()
    }
  })
  const header = (
    <DialogHeader>
      <DialogTitle>{hostActionLabels[action]} ({humanize(slug)})</DialogTitle>
    </DialogHeader>
  )
  const footer = (
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
      <Button type="submit" disabled={disabled}>{hostActionLabels[action]}</Button>
    </DialogFooter>
  )

  if (action === "configure") {
    return (
      <SettingsForm
        fields={app.fields}
        configured={app.configured}
        onSubmit={(settings) => {
          if (disabled) return

          send({ ...target, action, settings })
          close()
        }}
      >
        {({ inputs }) => (
          <>
            {header}
            <DialogBody>
              <div className="grid gap-3 text-sm">{inputs}</div>
            </DialogBody>
            {footer}
          </>
        )}
      </SettingsForm>
    )
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void purge.handleSubmit()
      }}
    >
      {header}
      <DialogBody>
        <div className="grid gap-3 text-sm">
          <p>{hostActionDescriptions[action](app)}</p>
          {action === "purge" && (
            <purge.Field name="confirm">
              {(field) => {
                const error = fieldError(field.state.meta)

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>Type {slug} to confirm</FieldLabel>
                    <Input
                      value={field.state.value}
                      autoComplete="off"
                      spellCheck={false}
                      autoCapitalize="none"
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {error && <FieldError role="alert">{error}</FieldError>}
                  </Field>
                )
              }}
            </purge.Field>
          )}
        </div>
      </DialogBody>
      {footer}
    </form>
  )
}

function Controls({ app, send, disabled }: { app: App; send: Send; disabled: boolean }) {
  const { origin } = useRouteContext({ from: "__root__" })
  const format = useFormat()
  const [action, choose] = useState<HostAction>()

  const { id, slug, status } = app

  const actions: Array<HostAction> = status === "removed"
    ? ["export", "purge"]
    : status === "disabled"
    ? ["enable", "export", "remove"]
    : status === "active"
    ? [
      ...app.running && !app.paused ? ["restart"] as const : ["start"] as const,
      ...app.paused ? [] : ["stop", "repair"] as const,
      ...app.fields.length && !app.paused ? ["configure"] as const : [],
      "export",
      "disable"
    ]
    : []

  return (
    <div className="grid gap-2 border-t pt-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <strong>{humanize(slug)} {app.version}</strong>
        <StatusValue name={status === "active" ? runtimeState(app) : status} />
        <span className="text-fg-muted">
          {app.static ? "Public static files" : format.bytes(app.databaseBytes) + " database"}
          {app.cpu && <span className="ml-3">{app.cpu} CPU, {app.memory} RAM</span>}
        </span>
        {app.running && app.healthy && (
          <a className="underline" href={app.origin} target="_blank" rel="noreferrer">Open app</a>
        )}
      </div>
      {status === "active" && app.sleeping && <p className="text-fg-muted">Starts when a job is due.</p>}
      <div className="flex flex-wrap gap-2">
        {actions.filter((item) => !app.static || item !== "export").map((item) => (
          <Button key={item} size="sm" variant="secondary" disabled={disabled} onClick={() => choose(item)}>
            {item === "configure" ? "Settings" : hostActionLabels[item]}
          </Button>
        ))}
        {app.exportUntil > Date.now() && (
          <a className="self-center underline" href={origin + "/system/installations/" + id + "/export"}>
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
        {action && actions.includes(action) && (
          <DialogContent>
            <ActionDialog
              key={action}
              app={app}
              action={action}
              send={send}
              disabled={disabled}
              close={() => choose(undefined)}
            />
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

// The same choices the app's Connections tab offers: an operation may ask each time, and a subscription may pause.
function LinkModeChoice({ use, plan, mode, choose }: {
  use: Plan["uses"][number]
  plan: Plan
  mode: Plan["uses"][number]["mode"]
  choose: (mode: Plan["uses"][number]["mode"]) => void
}) {
  if (use.kind === "operation" && use.approval !== "always") {
    return (
      <label className="flex items-center gap-2">
        <Checkbox checked={mode === "ask"} onCheckedChange={(ask) => choose(ask ? "ask" : "allow")} />
        <span>Ask each time before {plan.name} runs {use.providerName}: {linkLabel(use).toLowerCase()}</span>
      </label>
    )
  }
  if (use.kind !== "events") return null

  return (
    <label className="flex items-center gap-2">
      <Checkbox checked={mode === "paused"} onCheckedChange={(paused) => choose(paused ? "paused" : "allow")} />
      <span>Pause {linkLabel(use).toLowerCase()} from {use.providerName}</span>
    </label>
  )
}

function Approval(
  { plan, send, configured, disabled }: {
    plan: Plan
    send: Send
    configured: ReadonlyArray<string>
    disabled: boolean
  }
) {
  const [grants, setGrants] = useState(plan.optional.filter((key) => plan.grants.includes(key)))
  const optionalUses = plan.uses.filter((use) => !use.required)
  const useKey = (use: Plan["uses"][number]) => use.provider + " " + use.kind + " " + use.name + " " + use.version
  const [uses, setUses] = useState(optionalUses.filter((use) => use.selected).map(useKey))
  const [modes, setModes] = useState<Readonly<Record<string, Plan["uses"][number]["mode"]>>>(() =>
    Object.fromEntries(plan.uses.map((use) => [useKey(use), use.mode]))
  )
  const confirmable = plan.requests.filter((request) => request.confirmable)
  const [confirm, setConfirm] = useState<ReadonlyArray<string>>(plan.confirm)

  const changed = plan.optional.some((key) => grants.includes(key) !== plan.grants.includes(key)) ||
    optionalUses.some((use) => uses.includes(useKey(use)) !== use.selected) ||
    plan.uses.some((use) => modes[useKey(use)] !== use.mode) ||
    confirmable.some((request) => confirm.includes(request.id) !== plan.confirm.includes(request.id))
  const chosen = plan.uses.filter((use) => use.required ? use.selected : uses.includes(useKey(use)))
  const links = chosen.map((use) => ({
    provider: use.provider,
    kind: use.kind,
    name: use.name,
    version: use.version,
    mode: modes[useKey(use)] ?? use.mode
  }))
  const decline = (
    <Button
      type="button"
      variant="ghost"
      className="justify-self-start"
      disabled={disabled}
      onClick={() => send({ action: "decline", approval: plan.approval })}
    >
      Decline review
    </Button>
  )

  return (
    <div className="grid min-w-0 gap-3 border-t pt-3 wrap-anywhere">
      <strong>
        {plan.name} {plan.version}{" "}
        <span className="block text-xs font-normal text-fg-muted">
          {plan.official ? "Verified catalog publisher" : "Private publisher"}
        </span>
      </strong>
      <p>{plan.description}</p>
      <TrustReview plan={plan} />
      <p>
        <span className="block font-medium">Required permissions</span>
        {plan.required.join(", ") || "None"}
      </p>
      {plan.optional.map((key) => (
        <label className="flex items-center gap-2" key={key}>
          <Checkbox
            checked={grants.includes(key)}
            onCheckedChange={(checked) => setGrants(checked ? [...grants, key] : grants.filter((item) => item !== key))}
          />
          <span title={key}>{humanize(key)} (optional)</span>
        </label>
      ))}
      {optionalUses.map((use) => (
        <label className="flex items-center gap-2" key={useKey(use)}>
          <Checkbox
            checked={uses.includes(useKey(use))}
            onCheckedChange={(checked) =>
              setUses(checked ? [...uses, useKey(use)] : uses.filter((item) => item !== useKey(use)))}
          />
          <span>
            Let {plan.name} use {use.providerName}: {linkLabel(use).toLowerCase()} (optional)
            {linkTerms(use) && <span className="block text-xs text-fg-muted">{linkTerms(use)}</span>}
          </span>
        </label>
      ))}
      {chosen.map((use) => (
        <LinkModeChoice
          key={"mode " + useKey(use)}
          use={use}
          plan={plan}
          mode={modes[useKey(use)] ?? use.mode}
          choose={(mode) => setModes({ ...modes, [useKey(use)]: mode })}
        />
      ))}
      {confirmable.map((request) => (
        <label className="flex items-center gap-2" key={request.id}>
          <Checkbox
            checked={confirm.includes(request.id)}
            onCheckedChange={(checked) =>
              setConfirm(checked ? [...confirm, request.id] : confirm.filter((item) => item !== request.id))}
          />
          <span>
            Let {request.callerName} use {plan.name}: {linkLabel(request).toLowerCase()}
            {linkTerms(request) && <span className="block text-xs text-fg-muted">{linkTerms(request)}</span>}
          </span>
        </label>
      ))}
      {changed ?
        (
          <>
            <Button
              className="justify-self-start"
              disabled={disabled}
              onClick={() =>
                send({
                  action: "review",
                  source: "review:" + plan.approval,
                  grants,
                  links,
                  confirm,
                  label: new URL(plan.origin).hostname.split(".")[0]
                })}
            >
              Review permissions
            </Button>
            {decline}
          </>
        ) :
        (
          <SettingsForm
            className="grid min-w-0 gap-3"
            fields={plan.fields}
            configured={configured}
            publisher={plan.official ? undefined : plan.publisher}
            onSubmit={(settings) => {
              if (disabled) return

              send({ action: "apply", approval: plan.approval, publisher: plan.publisher, settings })
            }}
          >
            {({ inputs }) => (
              <>
                {inputs}
                <Button type="submit" className="justify-self-start" disabled={disabled}>
                  {plan.reinstall
                    ? "Reinstall with retained data"
                    : plan.update
                    ? "Approve and redeploy"
                    : "Approve and install"}
                </Button>
                {decline}
              </>
            )}
          </SettingsForm>
        )}
    </div>
  )
}

function Host(
  { host, refresh, updatesOnly, stale, installationId }: {
    installationId?: string | undefined
    updatesOnly: boolean
    host: typeof HostStatus.Type
    refresh: () => void
    stale: boolean
  }
) {
  const { href } = useScreen()
  const format = useFormat()
  const now = Date.now()
  const write = useWrite(manageHost)
  const refreshApplications = useAtomRefresh(applicationsAtom)
  const [pending, setPending] = useState("")
  const [commandId, setCommandId] = useState("")
  const [error, setError] = useState("")
  const [label, setLabel] = useState("")

  const latest = host.history[0]
  const receipt = host.history.find((item) => item.id === pending)
  const busy = write.pending || !!pending || latest?.phase === "running"
  const offline = host.offline

  // A finished host request can change the installed apps, so the list refetches once it settles.
  useEffect(() => {
    if (!receipt || receipt.phase === "running") return

    setPending("")
    refreshApplications()
  }, [receipt, refreshApplications])

  const send: Send = (request) => {
    setError("")

    void write.submit(request).then((exit) => {
      if (exit._tag === "Failure") {
        setError(
          failureMessage(AsyncResult.fromExit(exit)) ??
            "Couldn’t queue this request. Refresh, check the host and sign in again if needed."
        )

        return
      }

      setCommandId(exit.value.id)
      setPending(exit.value.id)
      refresh()
    })
  }

  const plan = host.review
  const disabled = busy || offline || stale

  if (installationId) {
    const app = host.managed.find((item) => item.id === installationId)
    if (!app) return null

    const command = host.history.find((item) => item.id === commandId)

    return (
      <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4">
        <h3 className="font-medium">Runtime</h3>
        {pending && <HostRequestPolling />}
        {stale && <Button variant="ghost" onClick={refresh}>Refresh host status</Button>}
        {offline && <p role="status">The host stopped responding.</p>}
        <Controls
          key={app.id + ":" + app.revision}
          app={app}
          send={send}
          disabled={disabled || restoring(host, app.id)}
        />
        {error && <p role="alert">{error}</p>}
        {command && (
          <p role={command.phase === "failed" ? "alert" : "status"}>
            <span className="block font-medium">{humanize(command.action)}</span>
            {command.message}
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="mx-3 my-4 grid min-w-0 gap-3 rounded-lg border border-hairline p-4 text-sm wrap-anywhere @min-[720px]:mx-[22px]">
      {pending && <HostRequestPolling />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{updatesOnly ? "Application updates" : "Application host"}</h2>
        <span className="text-xs text-fg-muted">
          {host.diagnostics
            ? host.capacity + " PostgreSQL connections available. Two reserved for migrations."
            : "Waiting for the first host report"}
        </span>
      </div>
      {host.inspectionErrors?.map((message) => <p key={message} role="alert">{message}</p>)}
      {stale && (
        <div role="status">
          Showing the last host report. Actions will resume when the host responds.
          <Button variant="ghost" onClick={() => refresh()}>Retry</Button>
        </div>
      )}
      {offline && <p role="alert">The host stopped responding. Check the host agent.</p>}
      {updatesOnly ? <AppUpdates host={host} send={send} disabled={disabled} /> : (
        <>
          {host.kit && (
            <p role="status">
              {host.kit.required
                ? "Save a new encrypted recovery kit and matching database backup."
                : "Kit generated " + format.when(host.kit.savedAt, now) + ". Keep a copy off this server."}
            </p>
          )}
          {host.diagnostics && (
            <details className="border-y border-hairline">
              <summary className="cursor-pointer py-3 font-medium">
                Host diagnostics and limits
                {host.diagnostics.incidents.some((item) => item.resolved === null) && (
                  <span className="ml-3 text-xs text-warning-fg">Open incidents</span>
                )}
              </summary>
              <HostHealth host={host} send={send} disabled={disabled} />
            </details>
          )}
          <AppPoints host={host} send={send} disabled={disabled} />
          <a className="underline" href={href("settings")}>Manage host settings and provider credentials</a>
          {host.managed.map((app) => (
            <Controls
              key={app.id + ":" + app.revision + ":" + app.paused}
              app={app}
              send={send}
              disabled={disabled || restoring(host, app.id)}
            />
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
                {item.refresh ? "Find signed " + item.name + " release" : "Review " + item.name + " " + item.version}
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
      {latest && (
        <p role={latest.phase === "failed" ? "alert" : "status"}>
          <span className="block font-medium">{humanize(latest.action)}</span>
          {latest.message}
        </p>
      )}
      {plan && plan.expires > now && (
        <Approval
          key={plan.approval}
          plan={plan}
          send={send}
          disabled={disabled || restoring(host, plan.id)}
          configured={host.managed.find((item) => item.id === plan.id)?.configured ?? []}
        />
      )}
      {!!host.history.length && (
        <details>
          <summary className="cursor-pointer">Operation history</summary>
          {host.history.map((row) => (
            <div key={row.id} className="mt-2 grid gap-1 border-t border-hairline pt-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{humanize(row.action)}</span>
                <StatusValue name={row.phase} />
                <time className="text-fg-muted tabular-nums">{format.when(row.at, now)}</time>
              </div>
              <p>{row.message}</p>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}

/**
 * The application host panel: installs, updates, health and per-app runtime controls. With `installationId`, only
 * that app's runtime controls.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationHost({ updatesOnly = false, installationId }: {
  updatesOnly?: boolean
  installationId?: string
} = {}) {
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)

  const host = Option.getOrUndefined(AsyncResult.value(result))
  if (host) {
    return (
      <Host
        installationId={installationId}
        updatesOnly={updatesOnly}
        host={host}
        refresh={refresh}
        stale={result._tag === "Failure"}
      />
    )
  }
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="mx-3 flex flex-wrap items-center gap-3 py-3 text-sm @min-[720px]:mx-[22px]">
        Couldn’t load the application host.
        <Button size="sm" variant="secondary" onClick={() => refresh()}>Retry</Button>
      </div>
    )
  }
  if (result._tag !== "Initial") return null
  return (
    <Skeleton loading label="Loading application host">
      <section
        className={"grid min-w-0 gap-3 rounded-lg border border-hairline p-4 " +
          (installationId ? "" : "mx-3 my-4 text-sm @min-[720px]:mx-[22px]")}
      >
        <h3 className="font-medium">
          {installationId ? "Runtime" : updatesOnly ? "Application updates" : "Application host"}
        </h3>
        <div className="grid gap-2 border-t pt-3">
          <p>Application version and current status</p>
          <div className="flex flex-wrap gap-2">
            {["Restart", "Pause", "Repair", "Settings"].map((name) => (
              <Button key={name} variant="secondary" size="sm" disabled>{name}</Button>
            ))}
          </div>
        </div>
      </section>
    </Skeleton>
  )
}
