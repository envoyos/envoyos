/**
 * Invite someone to one installed app.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { CopyButton } from "@envoyos/ui/copy-button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { UserPlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"
import { useForm } from "@tanstack/react-form"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useWrite } from "../../../hooks/useWrite.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { GuestActions } from "../../access/components/GuestActions.tsx"
import { inviteGuest } from "../atoms/installations.ts"
import { guestInviteForm, type GuestInviteValues, readsRecords } from "../model/guestInviteForm.ts"

type App = typeof Installed.Type

/**
 * An installed app that takes guests.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GuestApp = App & { readonly guestAccess: NonNullable<App["guestAccess"]> }

const roles = [
  { id: "reader", name: "View only" },
  { id: "contributor", name: "View and edit" },
  { id: "tester", name: "Try it with sample data" }
]

const custom = "custom"

const durations = [
  { id: "7", name: "7 days" },
  { id: "30", name: "30 days" },
  { id: "365", name: "1 year" },
  { id: "0", name: "Until I remove them" },
  { id: custom, name: "Another number of days" }
]

const readable = (app: GuestApp) => app.guestAccess.actions.filter(readsRecords)

/**
 * The invite button for `apps`, with its form and one-time link. The form asks for the app when there are several.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestInvite({ apps, label = "Invite guest", primary = false }: {
  apps: readonly [GuestApp, ...ReadonlyArray<GuestApp>]
  label?: string
  /** The page's main action, rather than one of several buttons. */
  primary?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <Dialog
      open={visible}
      onOpenChange={(open) => {
        if (!pending) setVisible(open)
      }}
    >
      <DialogTrigger render={<Button variant={primary ? "primary" : "secondary"} />}>
        {primary && <UserPlusIcon size={14} />}
        {label}
      </DialogTrigger>
      <DialogContent showClose={!pending} className="w-[min(440px,calc(100%-2rem))]">
        <InviteForm apps={apps} busy={setPending} />
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({ apps, busy }: {
  apps: readonly [GuestApp, ...ReadonlyArray<GuestApp>]
  busy: (pending: boolean) => void
}) {
  const [chosen, choose] = useState(apps[0].id)
  const app = apps.find(({ id }) => id === chosen) ?? apps[0]
  const write = useWrite(inviteGuest(app.id))
  const [exact, setExact] = useState(false)

  const read = readable(app)
  const schema = guestInviteForm(app.revision)
  const defaultValues: typeof GuestInviteValues.Encoded = {
    label: "",
    role: "reader",
    workspace: "family",
    days: "30",
    actions: read
  }

  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      busy(true)

      return write.submit(Schema.decodeSync(schema)(value)).finally(() => busy(false))
    }
  })

  const invitation = Option.getOrUndefined(AsyncResult.value(write.result))
  if (invitation) return <InvitationLink {...invitation} />

  function changeRole(role: string, next: GuestApp) {
    form.setFieldValue("role", role)
    form.setFieldValue("actions", role === "reader" ? readable(next) : next.guestAccess.actions)
    // Sample data lasts at most 30 days.
    if (role === "tester") {
      form.setFieldValue("days", "7")
      setExact(false)
    }
  }

  return (
    <form
      noValidate
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        if (!write.pending) void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>{apps.length === 1 ? "Invite someone to " + app.name : "Invite someone"}</DialogTitle>
        <DialogDescription>You get a private link to send them, then approve them once they open it.</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4 text-left">
        <form.Field name="label">
          {(field) => (
            <TextField label="Guest name" error={fieldError(field.state.meta)}>
              <Input
                maxLength={100}
                value={field.state.value}
                autoComplete="off"
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            </TextField>
          )}
        </form.Field>
        {apps.length > 1 && (
          <Choice
            label="App"
            value={app.id}
            options={apps.map(({ id, name }) => ({ id, name, icon: <AppMark app={id} /> }))}
            change={(id) => {
              const next = apps.find((item) => item.id === id)
              if (!next) return

              choose(next.id)
              const role = form.state.values.role
              changeRole(role === "tester" && !next.guestAccess.tester ? "reader" : role, next)
            }}
          />
        )}
        <form.Subscribe selector={(state) => state.values}>
          {(values) => {
            const testing = values.role === "tester"

            return (
              <>
                <Choice
                  label="They can"
                  value={values.role}
                  options={roles.filter(({ id }) => id !== "tester" || app.guestAccess.tester)}
                  change={(role) => changeRole(role, app)}
                />
                <form.Field name="days">
                  {(field) => {
                    const error = fieldError(field.state.meta)

                    return (
                      <>
                        <Choice
                          label="For how long"
                          value={exact ? custom : field.state.value}
                          options={testing ? durations.filter(({ id }) => id !== "0" && id !== "365") : durations}
                          change={(days) => {
                            setExact(days === custom)
                            if (days !== custom) field.handleChange(days)
                          }}
                        />
                        {exact && (
                          <TextField label="Number of days" error={error}>
                            <NumberInput
                              min={1}
                              max={testing ? 30 : 365}
                              unit="days"
                              value={field.state.value === "" ? null : Number(field.state.value)}
                              onValueChange={(value) => field.handleChange(value === null ? "" : String(value))}
                            />
                          </TextField>
                        )}
                      </>
                    )
                  }}
                </form.Field>
                <Disclosure label="More options">
                  {testing ?
                    <p className="text-xs text-fg-muted">They get their own space with sample records only.</p> :
                    (
                      <form.Field name="workspace">
                        {(field) => (
                          <TextField label="Shared space" error={fieldError(field.state.meta)}>
                            <Input
                              maxLength={48}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(event) => field.handleChange(event.currentTarget.value)}
                            />
                          </TextField>
                        )}
                      </form.Field>
                    )}
                  <form.Field name="actions">
                    {(field) => (
                      <GuestActions
                        available={values.role === "reader" ? read : app.guestAccess.actions}
                        selected={field.state.value}
                        update={field.handleChange}
                      />
                    )}
                  </form.Field>
                </Disclosure>
                <p className="text-xs text-pretty text-fg-muted">
                  Guests can’t spend AI credits, use your connected accounts or message anyone.
                </p>
              </>
            )
          }}
        </form.Subscribe>
        {write.message() && <p role="alert" className="text-danger-fg">{write.message()}</p>}
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button type="button" disabled={write.pending} variant="secondary" />}>Cancel</DialogClose>
        <Button type="submit" loading={write.pending} disabled={write.pending}>Create invitation</Button>
      </DialogFooter>
    </form>
  )
}

function TextField({ label, error, children }: { label: string; error: string | undefined; children: ReactNode }) {
  return (
    <Field className="grid gap-1.5" invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      {children}
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

function InvitationLink({ invitation, redeemUntil }: { invitation: string; redeemUntil: number }) {
  const format = useFormat()
  const link = origins("app").account + "#claim=" + encodeURIComponent(invitation)

  return (
    <>
      <DialogHeader>
        <DialogTitle>Send this link</DialogTitle>
        <DialogDescription>
          It works once, until {format.dateTime(redeemUntil)}. Approve them in Members after they open it.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <div className="flex gap-2">
          <Input
            aria-label="Invitation link"
            className="min-w-0 flex-1 font-mono text-xs"
            readOnly
            onFocus={(event) => event.target.select()}
            value={link}
          />
          <CopyButton value={link} label="Copy link" />
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="secondary" />}>Done</DialogClose>
      </DialogFooter>
    </>
  )
}
