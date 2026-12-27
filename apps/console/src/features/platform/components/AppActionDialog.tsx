/**
 * Asks before an action that stops an app or loses something. Deleting an app's data also asks for its name.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed, Request } from "@envoyos/protocol/Agent"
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
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { fieldError } from "../../../lib/fieldError.ts"
import {
  type HostAction,
  hostActionDescriptions,
  hostActionLabels,
  type NextRequest,
  uninstallRequests
} from "../model/hostActions.ts"
import { slugConfirmForm } from "../model/slugConfirmForm.ts"
import { SettingsForm } from "./ApplicationSettings.tsx"

type App = typeof Managed.Type

interface Props {
  readonly app: App
  /** The app's name, which the owner may have changed. */
  readonly name: string
  readonly action: HostAction
  readonly send: (request: typeof Request.Type, next?: NextRequest) => void
  readonly disabled: boolean
  readonly close: () => void
}

function AppSettingsDialog({ app, name, send, disabled, close }: Omit<Props, "action">) {
  const { id, slug, revision } = app

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Settings of {name}</DialogTitle>
        <DialogDescription>Saving restarts the app.</DialogDescription>
      </DialogHeader>
      <SettingsForm
        className="flex min-h-0 flex-col"
        fields={app.fields}
        configured={app.configured}
        onSubmit={(settings) => {
          if (disabled) return

          send({ action: "configure", id, slug, revision, settings })
          close()
        }}
      >
        {({ inputs }) => (
          <>
            <DialogBody className="grid gap-4">{inputs}</DialogBody>
            <DialogFooter>
              <DialogClose size="md" variant="ghost">Cancel</DialogClose>
              <Button type="submit" disabled={disabled}>{hostActionLabels.configure}</Button>
            </DialogFooter>
          </>
        )}
      </SettingsForm>
    </DialogContent>
  )
}

function Confirmation({ app, name, action, send, disabled, close }: Props & {
  action: Exclude<HostAction, "configure">
}) {
  const { id, slug, revision } = app
  const erase = action === "purge"
  const form = useForm({
    defaultValues: { confirm: "" },
    validators: erase ? { onChange: Schema.toStandardSchemaV1(slugConfirmForm(slug)) } : {},
    onSubmit: () => {
      if (disabled) return

      if (action === "purge") send({ action, id, slug, revision, confirm: slug })
      else if (action === "remove") send(...uninstallRequests(app))
      else send({ action, id, slug, revision })
      close()
    }
  })
  const label = hostActionLabels[action]

  return (
    <DialogContent className="sm:w-[420px]">
      <DialogHeader>
        <DialogTitle>{erase ? "Delete the data of " + name : label + " " + name}?</DialogTitle>
        <DialogDescription>{hostActionDescriptions[action](app)}</DialogDescription>
      </DialogHeader>
      <form
        noValidate
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        {erase && (
          <DialogBody>
            <form.Field name="confirm">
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
            </form.Field>
          </DialogBody>
        )}
        <DialogFooter>
          <DialogClose size="md" variant="ghost">Cancel</DialogClose>
          <Button type="submit" variant={erase || action === "remove" ? "danger" : "primary"} disabled={disabled}>
            {label}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

/**
 * The dialog of `action` on `app`. It sends the request and closes; the screen shows the progress.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppActionDialog({ action, ...props }: Props) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.close()
      }}
    >
      {action === "configure" ? <AppSettingsDialog {...props} /> : <Confirmation action={action} {...props} />}
    </Dialog>
  )
}
