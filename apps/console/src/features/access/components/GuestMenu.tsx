/**
 * What the owner can do with a member: approve, narrow or remove their access.
 * @stability unstable
 * @since 0.0.1
 */
import type { AccessChange } from "@envoyos/api/Dashboard"
import { appName } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useMemo, useState } from "react"

import { RowMenu } from "../../../components/RowMenu.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import type { Guest } from "../model/access.ts"
import { type GuestAction, guestActions } from "../model/accessActions.ts"
import { guestApprovalForm, narrowable } from "../model/guestApprovalForm.ts"
import { AccessConfirm } from "./AccessConfirm.tsx"
import { GuestActions } from "./GuestActions.tsx"

function ApproveGuest({ guest, close }: { guest: Guest & { readonly guest: string }; close: () => void }) {
  const schema = useMemo(() => guestApprovalForm(guest.guest), [guest.guest])
  const form = useForm({
    defaultValues: { code: "" },
    validators: { onChange: Schema.toStandardSchemaV1(schema), onSubmit: Schema.toStandardSchemaV1(schema) },
    onSubmitMeta: { send: (_: typeof AccessChange.Type) => {} },
    onSubmit: ({ meta }) => meta.send({ action: "confirm", guestId: guest.guest })
  })

  return (
    <AccessConfirm
      id={guest.id}
      title={"Approve " + guest.name + "?"}
      action={guestActions.confirm}
      request={(send) => void form.handleSubmit({ send })}
      close={close}
    >
      <p>Home shows them a code. Ask for it by phone or message, so you know it is really them.</p>
      <form.Field name="code">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <FieldLabel>Guest code</FieldLabel>
            <Input
              name={field.name}
              value={field.state.value}
              autoComplete="off"
              maxLength={9}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
          </Field>
        )}
      </form.Field>
    </AccessConfirm>
  )
}

function NarrowGuest({ guest, close }: { guest: Guest; close: () => void }) {
  const [permissions, setPermissions] = useState<ReadonlyArray<string>>(guest.actions)

  return (
    <AccessConfirm
      id={guest.id}
      title={"Reduce what " + guest.name + " can do"}
      action={guestActions.narrow}
      disabled={!narrowable(guest.actions, permissions)}
      request={(send) => {
        if (narrowable(guest.actions, permissions)) {
          send({ action: "narrow", revision: guest.revision, actions: [...permissions] })
        }
      }}
      close={close}
    >
      <p>Clear what they no longer need. To give it back, invite them again.</p>
      <GuestActions available={guest.actions} selected={permissions} update={setPermissions} />
    </AccessConfirm>
  )
}

const titles = {
  cancel: (guest) => `Remove ${guest.name}’s access?`,
  disable: (guest) => `Remove ${guest.name} from every app?`,
  reset: (guest) => `Reset ${guest.name}’s sample data?`
} satisfies Partial<Record<GuestAction, (guest: Guest) => string>>

const consequences = {
  cancel: (guest) => `They can no longer open ${guest.app === "*" ? "your apps" : appName(guest.app)}.`,
  disable: () => "They can’t open any of your apps. What they added to shared spaces stays.",
  reset: () => "This deletes the sample records they worked with."
} satisfies Partial<Record<GuestAction, (guest: Guest) => string>>

function GuestChange({ guest, action, close }: { guest: Guest; action: GuestAction; close: () => void }) {
  if (action === "narrow") return <NarrowGuest guest={guest} close={close} />
  if (action === "confirm") {
    return guest.guest === null ? null : <ApproveGuest guest={{ ...guest, guest: guest.guest }} close={close} />
  }

  return (
    <AccessConfirm
      id={guest.id}
      title={titles[action](guest)}
      action={guestActions[action]}
      request={(send) => {
        if (action !== "disable") send({ action })
        else if (guest.guest !== null) send({ action, guestId: guest.guest })
      }}
      close={close}
    >
      <p>{consequences[action](guest)}</p>
    </AccessConfirm>
  )
}

/**
 * The member row's approve button, while one is waiting, and its menu.
 * @internal
 */
export function GuestRowActions({ guest }: { guest: Guest }) {
  const [action, setAction] = useState<GuestAction>()
  const available = (Object.keys(guestActions) as Array<GuestAction>).filter((key) =>
    guestActions[key].available(guest)
  )

  return (
    <span className="flex items-center justify-end gap-2">
      {available.includes("confirm") && (
        <Button size="sm" aria-label={"Approve " + guest.name} onClick={() => setAction("confirm")}>Approve</Button>
      )}
      {available.length > 0 && (
        <RowMenu label={guest.name}>
          {available.map((key) => (
            <DropdownMenuItem key={key} onSelect={() => setAction(key)}>{guestActions[key].label}</DropdownMenuItem>
          ))}
        </RowMenu>
      )}
      {action && <GuestChange guest={guest} action={action} close={() => setAction(undefined)} />}
    </span>
  )
}
