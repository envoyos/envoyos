/**
 * An installed app's name and whether it is on.
 * @stability unstable
 * @since 0.0.1
 */
import { Change, type Installed } from "@envoyos/api/Installations"
import type { Managed } from "@envoyos/protocol/Agent"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { Option, Schema } from "effect"
import { useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { changeInstallation } from "../atoms/installations.ts"
import type { HostRequests } from "../hooks/useHostRequests.ts"
import { hostActionDescriptions } from "../model/hostActions.ts"

const decodeChange = Schema.decodeOption(Change)

type App = typeof Installed.Type

function RenameDialog({ app, close }: { app: App; close: () => void }) {
  const { notify } = useScreen()
  const write = useWrite(changeInstallation(app.id))
  const [name, setName] = useState(app.name)
  const [attempted, attempt] = useState(false)

  const payload = decodeChange({ action: "rename", revision: app.revision, name: name.trim() })
  const invalid = attempted && Option.isNone(payload)
  const save = (change: typeof Change.Type) =>
    void write.submit(change).then((exit) => {
      if (exit._tag === "Failure") return

      notify("Name saved")
      close()
    })

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !write.pending) close()
      }}
    >
      <DialogContent className="sm:w-[420px]" showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>Rename {app.name}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            attempt(true)
            if (Option.isSome(payload)) save(payload.value)
          }}
        >
          <DialogBody className="grid gap-2">
            <Field invalid={invalid}>
              <FieldLabel>Name</FieldLabel>
              <Input
                autoFocus
                disabled={write.pending}
                maxLength={128}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
              {invalid && <FieldError role="alert">Enter a name of up to 128 characters.</FieldError>}
            </Field>
            {write.message() && <p role="alert" className="text-xs text-danger-fg">{write.message()}</p>}
          </DialogBody>
          <DialogFooter>
            {app.nameSource === "owner" && (
              <Button
                className="sm:mr-auto"
                variant="ghost"
                disabled={write.pending}
                onClick={() => save({ action: "reset", revision: app.revision })}
              >
                Use “{app.defaultName}”
              </Button>
            )}
            <DialogClose size="md" variant="ghost" disabled={write.pending}>Cancel</DialogClose>
            <Button type="submit" loading={write.pending} disabled={write.pending || name.trim() === app.name}>
              Save name
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The row with the app's name.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppName({ app }: { app: App }) {
  const [renaming, setRenaming] = useState(false)
  const locked = app.nameLocked || (app.status !== "active" && app.status !== "disabled")

  return (
    <SettingsRow title="Name" hint={app.nameLocked ? "Set by the server’s configuration" : undefined}>
      <span className="min-w-0 truncate text-fg-muted">{app.name}</span>
      {!locked && <Button variant="secondary" onClick={() => setRenaming(true)}>Rename</Button>}
      {renaming && <RenameDialog app={app} close={() => setRenaming(false)} />}
    </SettingsRow>
  )
}

/**
 * The row with the app's on switch. Turning it off works without the host. Turning it on needs the host when the
 * server has not checked the app's health and credentials.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppPower({ app, managed, requests }: {
  app: App
  managed: typeof Managed.Type | undefined
  requests: HostRequests
}) {
  const { notify } = useScreen()
  const write = useWrite(changeInstallation(app.id))
  const [asking, setAsking] = useState(false)

  const active = app.status === "active"
  if (!active && app.status !== "disabled") return null

  const { revision } = app
  const failure = write.message()
  const save = (action: "enable" | "disable") =>
    void write.submit({ action, revision }).then((exit) => {
      if (exit._tag === "Failure") return

      notify(action === "enable" ? "App turned on" : "App turned off")
      setAsking(false)
    })
  const start = () => {
    if (app.canEnable) return save("enable")
    if (managed) requests.send({ action: "enable", id: managed.id, slug: managed.slug, revision: managed.revision })
  }

  return (
    <SettingsRow
      title="On"
      hint={failure && !asking
        ? <span role="alert" className="text-danger-fg">{failure}</span>
        : active
        ? "Turn it off to stop it and block its access. Your data stays."
        : "The app is off. Your data is still here."}
    >
      <Switch
        aria-label={app.name + " is on"}
        checked={active}
        disabled={write.pending || (!active && !app.canEnable && (!managed || requests.disabled))}
        onCheckedChange={(on) => on ? start() : setAsking(true)}
      />
      {asking && (
        <Confirm
          title={"Turn off " + app.name + "?"}
          action="Turn off"
          danger={false}
          pending={write.pending}
          failure={failure}
          onCancel={() => {
            write.reset()
            setAsking(false)
          }}
          onConfirm={() => save("disable")}
        >
          <p>{hostActionDescriptions.disable({})}</p>
        </Confirm>
      )}
    </SettingsRow>
  )
}
