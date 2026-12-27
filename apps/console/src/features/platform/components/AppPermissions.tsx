/**
 * What an installed app may do, one switch per permission, and what stops when one goes off.
 * @stability unstable
 * @since 0.0.1
 */
import { type Installed, Simulation } from "@envoyos/api/Installations"
import { type Permission, permissionLabel, permissionsOf } from "@envoyos/react-host/Permissions"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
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
import { Input } from "@envoyos/ui/input"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { Confirm } from "../../../components/Confirm.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { changeInstallation, simulateAccess } from "../atoms/installations.ts"
import { appLinksAtom } from "../atoms/links.ts"
import { linkPhrase, stoppedLinks } from "../model/links.ts"

type App = typeof Installed.Type

/**
 * The permissions of `app`. A switch saves at once. Turning one off asks first only when it would stop a connection
 * to another app, which the switch alone does not show.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppPermissions({ app }: { app: App }) {
  const { notify } = useScreen()
  const write = useWrite(changeInstallation(app.id))
  const links = useAtomValue(appLinksAtom(app.id))
  const [stopping, setStopping] = useState<{ grants: ReadonlyArray<string>; permission: Permission }>()

  const uses = AsyncResult.isSuccess(links) ? links.value.uses : []
  const active = app.status === "active"
  const required = permissionsOf(app.required)
  const optional = permissionsOf(app.optional)
  const save = (grants: ReadonlyArray<string>) =>
    void write.submit({ action: "grants", revision: app.revision, grants }).then((exit) => {
      if (exit._tag === "Failure") return

      setStopping(undefined)
      notify("Permissions updated")
    })
  const toggle = (permission: Permission, on: boolean) => {
    const rest = app.grants.filter((name) => !permission.names.includes(name))
    const grants = on ? [...rest, ...permission.names] : rest
    if (stoppedLinks(uses, grants).length > stoppedLinks(uses, app.grants).length) {
      return setStopping({ grants, permission })
    }

    save(grants)
  }
  const failure = write.message()

  return (
    <SettingsList title="Permissions" description={active ? undefined : "Turn the app on to change them."}>
      {!required.length && !optional.length && <SettingsRow title="It asks for nothing beyond its own data" />}
      {required.map(({ label }) => (
        <SettingsRow key={label} title={label}>
          <span className="text-xs text-fg-muted">Needed</span>
        </SettingsRow>
      ))}
      {optional.map((permission) => (
        <SettingsRow key={permission.label} title={permission.label}>
          <Switch
            aria-label={permission.label}
            checked={permission.names.every((name) => app.grants.includes(name))}
            disabled={!active || write.pending}
            onCheckedChange={(on) => toggle(permission, on)}
          />
        </SettingsRow>
      ))}
      {failure && !stopping && <p role="alert" className="px-4 py-2.5 text-xs text-danger-fg">{failure}</p>}
      {stopping && (
        <Confirm
          title={"Turn off “" + stopping.permission.label + "”?"}
          action="Turn off"
          danger
          pending={write.pending}
          failure={failure}
          onCancel={() => {
            write.reset()
            setStopping(undefined)
          }}
          onConfirm={() => save(stopping.grants)}
        >
          <p>{app.name} can no longer:</p>
          <ul className="grid list-disc gap-1 pl-5">
            {stoppedLinks(uses, stopping.grants).map((link) => (
              <li key={link.id}>{linkPhrase(link, link.provider.name)}</li>
            ))}
          </ul>
        </Confirm>
      )}
    </SettingsList>
  )
}

const decodeSimulation = Schema.decodeOption(Simulation)

/**
 * Asks the server whether the app may use one permission on one item, without running it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CheckAccess({ app }: { app: App }) {
  const names = [...app.required, ...app.optional]
  const check = useWrite(simulateAccess(app.id))
  const { reset } = check
  const [open, setOpen] = useState(false)
  const [operation, setOperation] = useState(names[0] ?? "")
  const [resource, setResource] = useState(app.slug)
  const [attempted, attempt] = useState(false)

  const payload = decodeSimulation({ operation, resource: resource.trim() })
  const invalid = attempted && Option.isNone(payload)
  const decision = Option.getOrUndefined(AsyncResult.value(check.result))
  if (!names.length) return null

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Check access</Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) reset()
          setOpen(next)
        }}
      >
        <DialogContent className="sm:w-[420px]">
          <DialogHeader>
            <DialogTitle>Check access</DialogTitle>
            <DialogDescription>Finds out whether {app.name} may do something. Nothing runs.</DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="flex min-h-0 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              attempt(true)
              if (Option.isSome(payload)) void check.submit(payload.value)
            }}
          >
            <DialogBody className="grid gap-4">
              <Choice
                label="Permission"
                options={names.map((name) => ({ id: name, name: permissionLabel(name) + " (" + name + ")" }))}
                value={operation}
                change={(name) => {
                  reset()
                  setOperation(name)
                }}
              />
              <Field invalid={invalid}>
                <FieldLabel>Item</FieldLabel>
                <Input
                  maxLength={256}
                  disabled={check.pending}
                  value={resource}
                  onChange={(event) => {
                    reset()
                    setResource(event.currentTarget.value)
                  }}
                />
                {invalid && <FieldError role="alert">Enter the item to check.</FieldError>}
              </Field>
              {decision && (
                <div role="status" className="grid gap-1 rounded-lg bg-field p-3 text-[13px]">
                  <StatusValue name={decision.decision} />
                  <p className="text-xs text-fg-muted wrap-anywhere">{decision.reason}</p>
                </div>
              )}
              {check.message() && <Alert announce tone="danger">{check.message()}</Alert>}
            </DialogBody>
            <DialogFooter>
              <DialogClose size="md" variant="ghost">Close</DialogClose>
              <Button type="submit" loading={check.pending} disabled={check.pending}>Check</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
