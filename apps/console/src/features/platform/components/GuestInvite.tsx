/**
 * Invite a guest to one installed app.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useForm } from "@tanstack/react-form"
import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { GuestActions } from "../../access/components/GuestActions.tsx"
import { inviteGuest } from "../atoms/installations.ts"
import { guestInviteForm, type GuestInviteValues, readsRecords } from "../model/guestInviteForm.ts"

type App = typeof Installed.Type

/**
 * The invite button of an installed app that offers guest access, with its form, review and one-time link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestInvite({ app, access }: { app: App; access: NonNullable<App["guestAccess"]> }) {
  const { operator, href } = useScreen()
  const write = useWrite(inviteGuest(app.id))
  const [visible, setVisible] = useState(false)
  const [review, setReview] = useState(false)
  const read = access.actions.filter(readsRecords)
  const schema = guestInviteForm(app.revision)
  const defaultValues: typeof GuestInviteValues.Encoded = {
    label: "",
    role: "reader",
    workspace: "",
    days: "7",
    actions: read
  }
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => {
      if (!review) return setReview(true)

      void write.submit(Schema.decodeSync(schema)(value))
    }
  })
  const invitation = Option.getOrUndefined(AsyncResult.value(write.result))

  if (!read.length) return <p className="text-sm text-fg-muted">Enable a guest read permission to invite people.</p>

  return (
    <Dialog
      open={visible}
      onOpenChange={(open) => {
        if (write.pending) return
        setVisible(open)
        if (open) return
        write.reset()
        form.reset(defaultValues)
        setReview(false)
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="secondary" />}>Invite guest</DialogTrigger>
      <DialogContent showClose={!write.pending}>
        <DialogHeader>
          <DialogTitle>{invitation ? "Invitation link" : review ? "Review invitation" : "Invite a guest"}</DialogTitle>
          <DialogDescription>
            {invitation
              ? "Send this one-time link privately. Confirm the guest’s identity in Guests after they claim it."
              : "Grant access to one workspace in " + app.name + ". Only you can administer EnvoyOS."}
          </DialogDescription>
        </DialogHeader>
        {invitation ?
          (
            <DialogBody className="grid gap-3">
              <Input
                aria-label="Invitation link"
                className="font-mono"
                readOnly
                onFocus={(event) => event.target.select()}
                value={operator.preview
                  ? "preview-only"
                  : origins("app").account + "#claim=" + encodeURIComponent(invitation.invitation)}
              />
              <p className="text-xs text-fg-muted">
                {operator.preview
                  ? "Preview only. No one can redeem this link."
                  : "Redeem by " + new Date(invitation.redeemUntil).toLocaleString() + "."}
              </p>
              <a className="text-fg underline" href={href("guests")}>Manage guests</a>
            </DialogBody>
          ) :
          (
            <form
              className="min-h-0 flex flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                if (!write.pending) void form.handleSubmit()
              }}
            >
              <DialogBody className="grid gap-3 text-left">
                <form.Subscribe selector={(state) => state.values}>
                  {(values) =>
                    review ?
                      (
                        <>
                          <p>
                            <strong className="wrap-anywhere">{values.label.trim()}</strong> will have {values.role}
                            {" "}
                            access {Number(values.days)
                              ? "for " + values.days + (values.days === "1" ? " day" : " days")
                              : "until revoked"}.
                          </p>
                          <p className="wrap-anywhere">
                            {values.role === "tester"
                              ? "The test workspace contains sample records only."
                              : "They can read private records in the " + values.workspace.trim() + " workspace."}
                          </p>
                          <p className="font-mono text-xs wrap-anywhere">{values.actions.join(", ")}</p>
                          <p>
                            Guests can’t spend AI credits, use connected accounts or send external messages. The link
                            expires in 24 hours. You’ll need to approve the guest before they can enter.
                          </p>
                          {write.failure && (
                            <p role="alert" className="text-danger">
                              {failureMessage(write.result) ??
                                "Couldn’t create the invitation. Refresh the app permissions and verify your owner session."}
                            </p>
                          )}
                        </>
                      ) :
                      (
                        <>
                          <form.Field name="label">
                            {(field) => {
                              const error = fieldError(field.state.meta)

                              return (
                                <Field invalid={!!error}>
                                  <FieldLabel>Guest name</FieldLabel>
                                  <Input
                                    maxLength={100}
                                    value={field.state.value}
                                    onBlur={field.handleBlur}
                                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                                  />
                                  {error && <FieldError role="alert">{error}</FieldError>}
                                </Field>
                              )
                            }}
                          </form.Field>
                          <form.Field name="role">
                            {(field) => (
                              <Field>
                                <FieldLabel>Access preset</FieldLabel>
                                <NativeSelect
                                  value={field.state.value}
                                  onChange={(event) => {
                                    const next = event.currentTarget.value
                                    field.handleChange(next)
                                    form.setFieldValue("actions", next === "reader" ? read : access.actions)
                                    if (next === "tester") form.setFieldValue("days", "7")
                                  }}
                                >
                                  <option value="reader">Reader</option>
                                  <option value="contributor">Contributor</option>
                                  {access.tester && <option value="tester">Tester</option>}
                                </NativeSelect>
                              </Field>
                            )}
                          </form.Field>
                          {values.role === "tester" ?
                            <p>EnvoyOS creates a separate test workspace for this invitation.</p> :
                            (
                              <form.Field name="workspace">
                                {(field) => {
                                  const error = fieldError(field.state.meta)

                                  return (
                                    <Field invalid={!!error}>
                                      <FieldLabel>Workspace ID</FieldLabel>
                                      <Input
                                        maxLength={48}
                                        value={field.state.value}
                                        placeholder="family"
                                        onBlur={field.handleBlur}
                                        onChange={(event) => field.handleChange(event.currentTarget.value)}
                                      />
                                      {error ? <FieldError role="alert">{error}</FieldError> : (
                                        <FieldDescription>
                                          Start with a lowercase letter. Use lowercase letters, digits and hyphens. The
                                          test- prefix is reserved.
                                        </FieldDescription>
                                      )}
                                    </Field>
                                  )
                                }}
                              </form.Field>
                            )}
                          <form.Field name="days">
                            {(field) => {
                              const error = fieldError(field.state.meta)
                              const testing = values.role === "tester"

                              return (
                                <Field invalid={!!error}>
                                  <FieldLabel>Access duration in days</FieldLabel>
                                  <Input
                                    type="number"
                                    min={testing ? 1 : 0}
                                    max={testing ? 30 : 365}
                                    value={field.state.value}
                                    onBlur={field.handleBlur}
                                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                                  />
                                  {error ? <FieldError role="alert">{error}</FieldError> : (
                                    <FieldDescription>
                                      {testing
                                        ? "Test access lasts 1 to 30 days."
                                        : "Use 1 to 365 days, or 0 for ongoing access."}
                                    </FieldDescription>
                                  )}
                                </Field>
                              )
                            }}
                          </form.Field>
                          <form.Field name="actions">
                            {(field) => {
                              const error = fieldError(field.state.meta)

                              return (
                                <>
                                  <GuestActions
                                    available={values.role === "reader" ? read : access.actions}
                                    selected={field.state.value}
                                    update={field.handleChange}
                                  />
                                  {error && <p role="alert" className="text-xs text-danger">{error}</p>}
                                </>
                              )
                            }}
                          </form.Field>
                        </>
                      )}
                </form.Subscribe>
              </DialogBody>
              <DialogFooter>
                {review ?
                  (
                    <Button type="button" variant="ghost" disabled={write.pending} onClick={() => setReview(false)}>
                      Back
                    </Button>
                  ) :
                  (
                    <DialogClose render={<Button type="button" disabled={write.pending} variant="ghost" />}>
                      Cancel
                    </DialogClose>
                  )}
                <form.Subscribe selector={(state) => state.canSubmit}>
                  {(canSubmit) => (
                    <Button type="submit" loading={write.pending} disabled={write.pending || !canSubmit}>
                      {review ? "Create invitation" : "Review invitation"}
                    </Button>
                  )}
                </form.Subscribe>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
