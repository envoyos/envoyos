/**
 * Settings of one installed app: name, status, permissions and guest access.
 * @stability unstable
 * @since 0.0.1
 */
import { Change, type Installed, Simulation } from "@envoyos/api/Installations"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { humanize } from "../../../lib/humanize.ts"
import { changeInstallation, simulateAccess } from "../atoms/installations.ts"
import { appLinksAtom } from "../atoms/links.ts"
import { readsRecords } from "../model/guestInviteForm.ts"
import { stoppedLinks } from "../model/links.ts"
import { linkLabel } from "./AppLinks.tsx"
import { GuestInvite } from "./GuestInvite.tsx"

const decodeSimulation = Schema.decodeOption(Simulation)
const decodeChange = Schema.decodeOption(Change)

type App = typeof Installed.Type
type Edit = typeof Change.Type

function TestAccess({ app, operation, close }: { app: App; operation: string; close: () => void }) {
  const check = useWrite(simulateAccess(app.id))
  const [resource, setResource] = useState(app.slug)

  const decision = Option.getOrUndefined(AsyncResult.value(check.result))
  const { reset } = check
  const payload = decodeSimulation({ operation, resource: resource.trim() })
  const [attempted, attempt] = useState(false)

  const invalid = attempted && Option.isNone(payload)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          reset()
          close()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Check access</DialogTitle>
          <DialogDescription>
            See whether {app.name} can use{" "}
            <code className="break-all">{operation}</code>. This check won’t run the operation or change access.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            attempt(true)
            if (Option.isSome(payload)) void check.submit(payload.value)
          }}
        >
          <DialogBody className="grid gap-3">
            <Field className="text-left" invalid={invalid}>
              <FieldLabel>Resource</FieldLabel>
              <Input
                maxLength={256}
                disabled={check.pending}
                value={resource}
                onChange={(event) => {
                  reset()
                  setResource(event.target.value)
                }}
              />
              {invalid && <FieldError role="alert">Enter the resource to check.</FieldError>}
            </Field>
            {decision && (
              <div role="status" className="grid gap-1 rounded-lg border border-hairline bg-field p-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusValue name={decision.decision} />
                  <span className="text-xs text-fg-muted">{humanize(decision.source)}</span>
                </div>
                <p className="wrap-anywhere">{decision.reason}</p>
              </div>
            )}
            {check.message() && <p role="alert" className="text-danger">{check.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" type="button" />}>Close</DialogClose>
            <Button type="submit" loading={check.pending} disabled={check.pending}>
              Check access
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ChangeReview({ app, change, close }: { app: App; change: Edit; close: () => void }) {
  const { notify } = useScreen()
  const write = useWrite(changeInstallation(app.id))
  const [name, setName] = useState(app.name)

  const payload = decodeChange(change.action === "rename" ? { ...change, name: name.trim() } : change)
  const [attempted, attempt] = useState(false)

  const invalid = attempted && Option.isNone(payload)
  const [title, description] = {
    disable: [
      "Disable app",
      "Block new access and remove this app from Home. Stored data stays intact. Cached copies may remain and signed links can work until they expire."
    ],
    enable: [
      "Enable app",
      "Restore access to this app with its current permissions."
    ],
    rename: ["Edit display name", "Use this name across Home and Console. The origin and app ID stay the same."],
    reset: [
      "Reset display name",
      "Use the publisher’s default name, “" + app.defaultName + "”, across Home and Console."
    ],
    grants: [
      "Update permissions",
      "Review access for " + app.name + ". Existing copies and signed links may remain available until they expire."
    ]
  }[change.action]
  const dismiss = () => {
    write.reset()
    close()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) dismiss()
      }}
    >
      <DialogContent showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            attempt(true)
            if (Option.isNone(payload)) return

            void write.submit(payload.value).then((exit) => {
              if (exit._tag === "Failure") return

              notify("Application updated")
              dismiss()
            })
          }}
        >
          <DialogBody className="grid gap-3">
            {change.action === "rename" && (
              <Field className="text-left" invalid={invalid}>
                <FieldLabel>Display name</FieldLabel>
                <Input
                  disabled={write.pending}
                  maxLength={128}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                {invalid && <FieldError role="alert">Enter a display name of up to 128 characters.</FieldError>}
              </Field>
            )}
            {change.action === "grants" &&
              app.optional.filter((item) => app.grants.includes(item) !== change.grants.includes(item)).map((item) => (
                <div key={item} className="flex items-start justify-between gap-3">
                  <code className="break-all">{item}</code>
                  <span>{change.grants.includes(item) ? "Allow" : "Revoke"}</span>
                </div>
              ))}
            {change.action === "grants" && <StoppedLinks app={app} grants={change.grants} />}
            {change.action === "enable" && (
              <p className="wrap-anywhere">
                <span className="block font-medium">Permissions</span>
                {app.grants.join(", ") || "None"}
              </p>
            )}
            <p className="text-xs text-fg-muted wrap-anywhere">
              {app.origin} <span className="block">Revision {change.revision}</span>
            </p>
            {write.message() && <p role="alert" className="text-danger">{write.message()}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" disabled={write.pending} type="button" />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              loading={write.pending}
              disabled={write.pending ||
                (Option.isSome(payload) && payload.value.action === "rename" && payload.value.name === app.name)}
            >
              {change.action === "rename" ? "Save name" : title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// Removing a grant such as `apps.call` stops every allowed link that needs it, which the grant list alone hides.
function StoppedLinks({ app, grants }: { app: App; grants: ReadonlyArray<string> }) {
  const links = useAtomValue(appLinksAtom(app.id))
  const stopped = AsyncResult.isSuccess(links) ? stoppedLinks(links.value.uses, grants) : []
  if (!stopped.length) return null

  return (
    <div role="note" className="grid gap-1 rounded-md border border-warning-fg/25 bg-warning-fg/5 p-3 text-xs">
      <p className="font-medium">These connections stop working</p>
      <ul className="grid gap-0.5">
        {stopped.map((link) => <li key={link.id}>{linkLabel(link)} from {link.provider.name}</li>)}
      </ul>
    </div>
  )
}

function Permissions({ app, review }: { app: App; review: (change: Edit) => void }) {
  const [grants, setGrants] = useState(app.grants)
  const [test, setTest] = useState("")

  const changed = app.optional.some((item) => grants.includes(item) !== app.grants.includes(item))

  return (
    <section className="grid min-w-0 gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Permissions</h3>
        {changed
          ? (
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => setGrants(app.grants)}>Discard</Button>
              <Button size="sm" onClick={() => review({ action: "grants", revision: app.revision, grants })}>
                Review changes
              </Button>
            </div>
          )
          : (
            <span className="text-xs text-fg-muted">
              {app.grants.length}
              {app.status === "active" ? " granted" : " configured"}
            </span>
          )}
      </header>
      <ul className="divide-y divide-hairline rounded-lg border border-hairline">
        {!app.required.length && !app.optional.length && (
          <li className="p-4 text-fg-muted">No permissions requested.</li>
        )}
        {[...app.required, ...app.optional].map((operation) => {
          const required = app.required.includes(operation)

          return (
            <li className="flex flex-wrap items-center gap-3 px-4 py-3" key={operation}>
              <div className="mr-auto grid min-w-0 gap-1">
                <span className="font-medium wrap-anywhere">{humanize(operation)}</span>
                <code className="break-all text-xs text-fg-muted">{operation}</code>
                <span className="text-xs text-fg-muted">
                  <span className="mr-3">{required ? "Required" : "Optional"}</span>
                  {grants.includes(operation) !== app.grants.includes(operation)
                    ? (grants.includes(operation) ? "Will grant" : "Will revoke")
                    : app.grants.includes(operation)
                    ? (app.status === "active" ? "Granted" : "Inactive")
                    : "Off"}
                </span>
              </div>
              <Button aria-label={"Check " + operation} variant="ghost" size="sm" onClick={() => setTest(operation)}>
                Check
              </Button>
              <Switch
                size="sm"
                aria-label={operation}
                checked={grants.includes(operation)}
                disabled={required || app.status !== "active"}
                onCheckedChange={(checked) =>
                  setGrants(checked ? [...grants, operation] : grants.filter((item) => item !== operation))}
              />
            </li>
          )
        })}
      </ul>
      {test && <TestAccess app={app} operation={test} close={() => setTest("")} />}
    </section>
  )
}

/**
 * The settings panel of one installed app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InstallationPanel({ app }: { app: App }) {
  const format = useFormat()
  const [change, setChange] = useState<Edit>()

  const { status, revision } = app
  const active = status === "active"
  const editable = active || status === "disabled"

  return (
    <>
      <section className="min-w-0 divide-y divide-hairline rounded-lg border border-hairline">
        <dl className="grid grid-cols-2 gap-4 p-4 @min-[640px]:grid-cols-4 [&_dt]:text-xs [&_dt]:text-fg-muted [&_dd]:mt-1 [&_dd]:wrap-anywhere">
          <div>
            <dt>Publisher</dt>
            <dd>{app.publisher}</dd>
          </div>
          <div>
            <dt>Version</dt>
            <dd>{app.version}</dd>
          </div>
          <div>
            <dt>Last used</dt>
            <dd>{app.lastUsed === null ? "Never" : format.when(app.lastUsed, Date.now())}</dd>
          </div>
          <div>
            <dt>Revision</dt>
            <dd>{revision}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 p-4">
          <div className="mr-auto min-w-0">
            <h3 className="font-medium">Display name</h3>
            <p className="text-xs text-fg-muted wrap-anywhere">
              {app.nameLocked
                ? "Locked by operator"
                : app.nameSource === "publisher"
                ? "Publisher default"
                : "Custom name (default " + app.defaultName + ")"}
            </p>
          </div>
          {!app.nameLocked && editable && (
            <>
              {app.nameSource === "owner" && (
                <Button size="sm" variant="ghost" onClick={() => setChange({ revision, action: "reset" })}>
                  Reset
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setChange({ revision, action: "rename", name: app.name })}
              >
                Edit name
              </Button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 p-4">
          <div className="mr-auto min-w-0">
            <h3 className="font-medium">Installation</h3>
            <p className="break-all font-mono text-xs text-fg-muted">{app.id}</p>
          </div>
          {active && app.healthy && app.guestAccess?.actions.some(readsRecords) && (
            <GuestInvite key={app.revision} apps={[{ ...app, guestAccess: app.guestAccess }]} />
          )}
          {status === "disabled" && !app.canEnable && (
            <p className="text-xs text-fg-muted">Verify health and credentials on the host before enabling.</p>
          )}
          {(active || app.canEnable) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setChange({ revision, action: active ? "disable" : "enable" })}
            >
              {active ? "Disable app" : "Enable app"}
            </Button>
          )}
        </div>
      </section>
      <Permissions key={revision} app={app} review={setChange} />
      {change && <ChangeReview app={app} change={change} close={() => setChange(undefined)} />}
    </>
  )
}
