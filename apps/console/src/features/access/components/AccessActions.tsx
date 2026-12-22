/**
 * Menus and confirmations for the owner's access changes, each bound to its record's own write.
 * @stability unstable
 * @since 0.0.1
 */
import type { AccessChange } from "@envoyos/api/Dashboard"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { EllipsisIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { type ReactNode, useMemo, useState } from "react"

import { Confirm } from "../../../components/Confirm.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { display } from "../../../lib/displayValue.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { changeAccess } from "../atoms/access.ts"
import type { Device, Guest, Share } from "../model/access.ts"
import { deviceActions, type GuestAction, guestActions, shareActions } from "../model/accessActions.ts"
import { guestApprovalForm, narrowable } from "../model/guestApprovalForm.ts"
import { shareTerms } from "../model/shares.ts"
import { GuestActions } from "./GuestActions.tsx"

type Send = (payload: typeof AccessChange.Type) => void

// `request` builds the change and passes it to `send`, so a dialog with a form can validate before it sends.
function AccessConfirm({ id, action, request, disabled, close, children }: {
  id: string
  action: { readonly label: string; readonly receipt: string; readonly danger: boolean }
  request: (send: Send) => void
  disabled?: boolean
  close: () => void
  children: ReactNode
}) {
  const { notify } = useScreen()
  const write = useWrite(changeAccess(id))

  function send(payload: typeof AccessChange.Type) {
    void write.submit(payload).then((exit) => {
      if (!Exit.isSuccess(exit)) return

      notify(action.receipt)
      close()
    })
  }

  return (
    <Confirm
      title={action.label + "?"}
      action={action.label}
      danger={action.danger}
      pending={write.pending}
      disabled={disabled ?? false}
      failure={write.failure === undefined
        ? undefined
        : failureMessage(write.result) ?? "Couldn’t complete this action. Check the current state before retrying."}
      onConfirm={() => request(send)}
      onCancel={close}
    >
      {children}
    </Confirm>
  )
}

function GuestTerms({ guest }: { guest: Guest }) {
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm [&_dt]:text-fg-muted [&_dd]:wrap-anywhere">
        <dt>Application</dt>
        <dd>{guest.app === "*" ? "All apps" : <AppLabel app={guest.app} />}</dd>
        <dt>Workspace</dt>
        <dd>{guest.workspace}</dd>
        <dt>Role</dt>
        <dd>{humanize(guest.role)}</dd>
        <dt>Expires</dt>
        <dd>{display("expires", guest.expires)}</dd>
      </dl>
    </>
  )
}

function ApproveGuest({ guest, close }: { guest: Guest & { readonly guest: string }; close: () => void }) {
  const schema = useMemo(() => guestApprovalForm(guest.guest), [guest.guest])
  const form = useForm({
    defaultValues: { code: "" },
    validators: { onChange: Schema.toStandardSchemaV1(schema), onSubmit: Schema.toStandardSchemaV1(schema) },
    onSubmitMeta: { send: (_: typeof AccessChange.Type) => {} },
    onSubmit: ({ meta }) => meta.send({ action: "confirm", guestId: guest.guest })
  })

  const valid = useStore(form.store, (state) => state.canSubmit)

  return (
    <AccessConfirm
      id={guest.id}
      action={guestActions.confirm}
      disabled={!valid}
      request={(send) => void form.handleSubmit({ send })}
      close={close}
    >
      <GuestTerms guest={guest} />
      {guest.actions.length > 0 && <p className="font-mono text-xs">{guest.actions.join(", ")}</p>}
      <p>
        {guest.role === "tester"
          ? "Only synthetic test records are available."
          : "This grants access to records in the selected workspace."} AI spend and external messages are off.
      </p>
      <p>
        Ask the recipient for their guest ID over a separate trusted channel. Check that it matches {guest.guest}.
      </p>
      <form.Field name="code">
        {(field) => (
          <Field invalid={!!fieldError(field.state.meta)}>
            <FieldLabel>Last six characters of guest ID</FieldLabel>
            <Input
              name={field.name}
              value={field.state.value}
              autoComplete="off"
              maxLength={6}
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
      action={guestActions.narrow}
      disabled={!narrowable(guest.actions, permissions)}
      request={(send) => {
        if (narrowable(guest.actions, permissions)) {
          send({ action: "narrow", revision: guest.revision, actions: [...permissions] })
        }
      }}
      close={close}
    >
      <GuestTerms guest={guest} />
      <p>Clear the permissions to remove. To expand access, revoke this grant and invite the person again.</p>
      <GuestActions available={guest.actions} selected={permissions} update={setPermissions} />
    </AccessConfirm>
  )
}

function GuestChange({ guest, action, close }: { guest: Guest; action: GuestAction; close: () => void }) {
  if (action === "confirm" && guest.guest !== null) {
    return <ApproveGuest guest={{ ...guest, guest: guest.guest }} close={close} />
  }
  if (action === "narrow") return <NarrowGuest guest={guest} close={close} />

  function request(send: Send) {
    if (action === "disable" && guest.guest !== null) send({ action, guestId: guest.guest })
    if (action === "cancel" || action === "reset") send({ action })
  }

  return (
    <AccessConfirm id={guest.id} action={guestActions[action]} request={request} close={close}>
      <p>{guest.name}</p>
      {action === "cancel" && <GuestTerms guest={guest} />}
      {action === "disable" && (
        <p>
          This disables guest {guest.guest}{" "}
          across all applications and revokes every grant. Shared contributions stay in their workspaces.
        </p>
      )}
      {action === "reset" && <p>This deletes the guest’s demo records.</p>}
    </AccessConfirm>
  )
}

function RowMenu<Action extends string>({ name, actions, open }: {
  name: string
  actions: ReadonlyArray<readonly [Action, string]>
  open: (action: Action) => void
}) {
  if (!actions.length) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        bare
        aria-label={"Actions for " + name}
        className="focus-ring inline-grid size-6 place-items-center rounded-md text-fg-muted hover:bg-selected hover:text-fg"
      >
        <EllipsisIcon size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map(([action, label]) => (
          <DropdownMenuItem key={action} onSelect={() => open(action)}>{label}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * The changes available for one invitation, in a row menu.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestMenu({ guest }: { guest: Guest }) {
  const [action, setAction] = useState<GuestAction>()
  const available = (Object.keys(guestActions) as Array<GuestAction>).filter((key) =>
    guestActions[key].available(guest)
  )

  return (
    <>
      <RowMenu
        name={guest.name}
        actions={available.map((key) => [key, guestActions[key].label] as const)}
        open={setAction}
      />
      {action && <GuestChange guest={guest} action={action} close={() => setAction(undefined)} />}
    </>
  )
}

function RevokeShare({ share, close }: { share: Share; close: () => void }) {
  const { scope, access, recipient } = shareTerms(share)

  return (
    <AccessConfirm
      id={share.id}
      action={shareActions.unpublish}
      request={(send) => send({ action: "unpublish" })}
      close={close}
    >
      <p>{share.name}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm [&_dt]:text-fg-muted [&_dd]:wrap-anywhere">
        <dt>Application</dt>
        <dd>{share.app === "*" ? "All apps" : <AppLabel app={share.app} />}</dd>
        <dt>Recipient</dt>
        <dd>{recipient}</dd>
        <dt>Scope</dt>
        <dd>{scope}</dd>
        <dt>Access</dt>
        <dd>{access}</dd>
        <dt>Expires</dt>
        <dd>{display("expires", share.expires)}</dd>
      </dl>
      <p>
        This stops new requests and ends viewer sessions. Downloaded copies remain with recipients. Direct download URLs
        can still work until they expire.
      </p>
    </AccessConfirm>
  )
}

/**
 * Revoke one share from a row menu.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ShareMenu({ share }: { share: Share }) {
  const [open, setOpen] = useState(false)
  const actions = shareActions.unpublish.available(share) ? [["unpublish", shareActions.unpublish.label] as const] : []

  return (
    <>
      <RowMenu name={share.name} actions={actions} open={() => setOpen(true)} />
      {open && <RevokeShare share={share} close={() => setOpen(false)} />}
    </>
  )
}

/**
 * Revoke one share from its detail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RevokeShareButton({ share }: { share: Share }) {
  const [open, setOpen] = useState(false)

  if (!shareActions.unpublish.available(share)) return null

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{shareActions.unpublish.label}</Button>
      {open && <RevokeShare share={share} close={() => setOpen(false)} />}
    </>
  )
}

/**
 * Revoke one paired device from its detail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RevokeDeviceButton({ device }: { device: Device }) {
  const [open, setOpen] = useState(false)

  if (!deviceActions.revoke.available(device)) return null

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{deviceActions.revoke.label}</Button>
      {open && (
        <AccessConfirm
          id={device.id}
          action={deviceActions.revoke}
          request={(send) => send({ action: "revoke" })}
          close={() => setOpen(false)}
        >
          <p>{device.name}</p>
        </AccessConfirm>
      )}
    </>
  )
}
