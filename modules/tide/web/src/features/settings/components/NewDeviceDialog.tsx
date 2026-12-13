import { useAtomSet } from "@effect/atom-react/Hooks"
import type { Scope } from "@envoyos/tide-domain/Auth"
import { Conflict } from "@envoyos/tide-domain/Errors"
import { Button } from "@envoyos/tide-ui/button"
import { Checkbox, CheckboxGroup } from "@envoyos/tide-ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/tide-ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { CopyField } from "@envoyos/tide-ui/tide/settings/copy-field"
import { useForm } from "@tanstack/react-form"
import * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import { TriangleAlertIcon } from "lucide-react"
import { type FormEvent, type ReactNode, useCallback, useMemo, useState } from "react"
import { appName } from "../../../lib/identity.ts"
import { createDeviceAtom, devicesReactivityKey, securityReactivityKey } from "../atoms/settings.ts"
import { needsVerification, VerifyAccess } from "./DeviceAccess.tsx"
import { typedName } from "./RenameDialog.tsx"
import { shownError, TextField } from "./TextField.tsx"

const KEYS = [devicesReactivityKey, securityReactivityKey]

// An agent reads, and writes when it may; the extension pairs with a code instead (`PairExtensionDialog`).
type DeviceScope = Extract<Scope, "read" | "write">

const SCOPES: ReadonlyArray<{ readonly scope: DeviceScope; readonly label: string; readonly detail: string }> = [
  { scope: "read", label: "Read", detail: "Accounts, captures, suggestions and results." },
  { scope: "write", label: "Write", detail: "Suggestions, notes and plans." }
]

const DeviceForm = Schema.toStandardSchemaV1(Schema.Struct({
  name: typedName(50),
  scopes: Schema.Array(Schema.Literals(["read", "write"])).check(
    Schema.isMinLength(1, { message: "Pick at least one." })
  )
}))

const DEFAULTS: { readonly name: string; readonly scopes: ReadonlyArray<DeviceScope> } = {
  name: "",
  scopes: ["read", "write"]
}
const isSubmitting = (state: { readonly isSubmitting: boolean }) => state.isSubmitting

/**
 * Makes a device token for the API: a name and what it may do, then the token, shown this once with its copy button. Closing
 * forgets it.
 */
export function NewDeviceDialog({ open, onOpenChange }: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  const create = useAtomSet(createDeviceAtom, { mode: "promiseExit" })
  const [made, setMade] = useState<{ readonly name: string; readonly token: string } | null>(null)
  const [problem, setProblem] = useState<ReactNode>(null)

  const form = useForm({
    defaultValues: DEFAULTS,
    validators: { onChange: DeviceForm, onSubmit: DeviceForm },
    onSubmit: async ({ value }) => {
      setProblem(null)
      const exit = await create({
        payload: { name: value.name.trim(), scopes: value.scopes },
        reactivityKeys: KEYS
      })
      if (Exit.isSuccess(exit)) return setMade({ name: exit.value.device.name, token: exit.value.token })
      if (needsVerification(exit.cause)) return setProblem(<VerifyAccess />)
      setProblem(
        Cause.squash(exit.cause) instanceof Conflict ?
          `You have the most devices ${appName} allows. Revoke one you no longer use first.` :
          "The device wasn't made. Try again in a moment."
      )
    }
  })
  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void form.handleSubmit()
  }, [form])
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  // Once closed, the token is gone for good and the next dialog starts afresh.
  const settled = useCallback((isOpen: boolean) => {
    if (isOpen) return
    setMade(null)
    setProblem(null)
    form.reset()
  }, [form])

  return (
    <Dialog open={open} onOpenChange={onOpenChange} onOpenChangeComplete={settled}>
      <DialogContent className="settings-surface sm:w-[480px]" showClose={made === null}>
        {made === null ?
          (
            <form noValidate onSubmit={submit}>
              <DialogHeader>
                <DialogTitle>New device</DialogTitle>
                <DialogDescription>
                  A token for the {appName} API. It expires after 30 days.
                </DialogDescription>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-5">
                <form.Field name="name">
                  {(field) => (
                    <TextField
                      label="Name"
                      placeholder="Claude on the laptop"
                      value={field.state.value}
                      error={shownError(field.state.meta, field.form.state.submissionAttempts > 0)}
                      onChange={field.handleChange}
                      onBlur={field.handleBlur}
                    />
                  )}
                </form.Field>
                <form.Field name="scopes">
                  {(field) => (
                    <ScopesField
                      value={field.state.value}
                      error={shownError(field.state.meta, field.form.state.submissionAttempts > 0)}
                      onChange={field.handleChange}
                    />
                  )}
                </form.Field>
                {problem === null ? null : <p role="alert" className="text-[14px] text-danger-fg">{problem}</p>}
              </DialogBody>
              <DialogFooter>
                <Button variant="secondary" onClick={close}>Cancel</Button>
                <form.Subscribe selector={isSubmitting}>
                  {(submitting) => <Button type="submit" loading={submitting}>Make the token</Button>}
                </form.Subscribe>
              </DialogFooter>
            </form>
          ) :
          <TokenShown name={made.name} token={made.token} onDone={close} />}
      </DialogContent>
    </Dialog>
  )
}

function ScopesField({ value, error, onChange }: {
  readonly value: ReadonlyArray<string>
  readonly error: string | undefined
  readonly onChange: (scopes: ReadonlyArray<DeviceScope>) => void
}) {
  const change = useCallback(
    (next: Array<string>) =>
      onChange(SCOPES.map(({ scope }) => scope).filter((scope): scope is DeviceScope => next.includes(scope))),
    [onChange]
  )
  const selected = useMemo(() => [...value], [value])
  return (
    <Field invalid={error !== undefined}>
      <FieldLabel>It may</FieldLabel>
      <CheckboxGroup value={selected} onValueChange={change} className="gap-2.5">
        {SCOPES.map(({ scope, label, detail }) => (
          // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the label wraps its checkbox
          <label key={scope} className="flex cursor-pointer items-start gap-3 rounded-[10px] py-1">
            <Checkbox value={scope} className="mt-0.5" />
            <span className="grid gap-0.5">
              <span className="text-[14px] leading-5 font-medium text-fg">{label}</span>
              <span className="text-[13px] leading-[18px] text-fg-muted">{detail}</span>
            </span>
          </label>
        ))}
      </CheckboxGroup>
      {error === undefined ? null : <FieldError match>{error}</FieldError>}
    </Field>
  )
}

function TokenShown({ name, token, onDone }: {
  readonly name: string
  readonly token: string
  readonly onDone: () => void
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{`${name} is ready`}</DialogTitle>
        <DialogDescription>Paste this token where your agent asks for it.</DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-3">
        <CopyField value={token} label="the token" />
        <p className="flex items-start gap-2 rounded-[10px] bg-warning-tint px-3 py-2.5 text-[13px] leading-[18px] text-warning-fg">
          <TriangleAlertIcon aria-hidden="true" className="mt-px size-4 shrink-0" />
          You won't see it again. Copy it now; if it's lost, revoke the device and make another.
        </p>
      </DialogBody>
      <DialogFooter>
        <Button onClick={onDone}>Done</Button>
      </DialogFooter>
    </>
  )
}
