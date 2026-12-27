/**
 * How one app updates, when it differs from the others.
 * @stability unstable
 * @since 0.0.1
 */
import type { Request } from "@envoyos/protocol/Agent"
import type { UpdatePolicy } from "@envoyos/protocol/Updates"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { AppUpdatesForm, type AppUpdatesValues, appUpdatesValues } from "../../platform/model/appUpdateOverrideForm.ts"
import { FormDialog } from "./FormDialog.tsx"

type Policy = typeof UpdatePolicy.Type

const modes = [
  { id: "", name: "Like the other apps" },
  { id: "manual", name: "When I choose" },
  { id: "patch", name: "Small fixes by itself" },
  { id: "stable", name: "Every release by itself" },
  { id: "beta", name: "Every release and beta by itself" },
  { id: "pinned", name: "Keep the version I have" }
]

/**
 * Saves the app's own update mode and release source into the update policy.
 * @internal
 */
export function AppUpdateSettings({ slug, name, policy, disabled, send, close }: {
  slug: string
  name: string
  policy: Policy
  disabled: boolean
  send: (request: typeof Request.Type) => void
  close: () => void
}) {
  // The form edits the whole policy, so the choices for the other apps are sent back as they are.
  const slugs = [slug, ...policy.overrides.map((row) => row.slug).filter((other) => other !== slug)]
  const defaultValues: typeof AppUpdatesValues.Encoded = appUpdatesValues(policy, slugs)
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(AppUpdatesForm) },
    onSubmit: ({ value }) => {
      if (disabled) return

      send({ action: "policy", policy: Schema.decodeSync(AppUpdatesForm)(value) })
      close()
    }
  })

  return (
    <FormDialog
      title={"Updates for " + name}
      description="Applies to this app only."
      action="Save"
      pending={false}
      failure={undefined}
      submit={() => void form.handleSubmit()}
      close={close}
    >
      <form.Field name="overrides[0].mode">
        {(field) => <Choice label="Update" options={modes} value={field.state.value} change={field.handleChange} />}
      </form.Field>
      <form.Field name="overrides[0].repository">
        {(field) => {
          const error = fieldError(field.state.meta)

          return (
            <Field className="grid min-w-0 gap-1.5" invalid={!!error}>
              <FieldLabel>Get releases from</FieldLabel>
              <Input
                value={field.state.value}
                placeholder={slug === "tide" ? "envoyos/tide" : "owner/repository"}
                autoCapitalize="none"
                spellCheck={false}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              {error
                ? <FieldError role="alert">{error}</FieldError>
                : <FieldDescription>A public GitHub repository.</FieldDescription>}
            </Field>
          )
        }}
      </form.Field>
    </FormDialog>
  )
}
