/**
 * Collect publisher-declared settings without sending stored values back to the browser.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import type { ReactNode } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { applicationSettingsForm, applicationSettingsValues } from "../model/applicationSettings.ts"

type Fields = typeof Managed.Type["fields"]

const names: Readonly<Record<string, string>> = { true: "On", false: "Off" }

/**
 * A form for an app's settings. `children` places the rendered inputs and the footer inside the form, so a dialog
 * can split them between its body and footer. When `publisher` is given, the owner must type its fingerprint first.
 * `onSubmit` gets only the settings to change: a cleared key maps to `""` and a blank one is left out.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsForm({ fields, configured, publisher, className, onSubmit, children }: {
  fields: Fields
  configured: ReadonlyArray<string>
  publisher?: string | undefined
  className?: string
  onSubmit: (settings: Readonly<Record<string, string>>) => void
  children: (parts: { inputs: ReactNode }) => ReactNode
}) {
  const schema = applicationSettingsForm({ fields, configured, publisher })
  const form = useForm({
    defaultValues: applicationSettingsValues(fields),
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) => onSubmit(Schema.decodeSync(schema)(value))
  })

  const inputs = (
    <>
      {publisher !== undefined && (
        <form.Field name="publisher">
          {(field) => {
            const error = fieldError(field.state.meta)

            return (
              <Field invalid={!!error}>
                <FieldLabel>Publisher fingerprint</FieldLabel>
                <Input
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {error
                  ? <FieldError role="alert">{error}</FieldError>
                  : <FieldDescription>Copy it from the publisher’s own site, not from this file.</FieldDescription>}
              </Field>
            )
          }}
        </form.Field>
      )}
      {fields.map((setting) => {
        const set = configured.includes(setting.key)

        if (setting.generated) {
          return (
            <p key={setting.key} className="text-xs text-fg-muted">
              {setting.label}: {set ? "keeps its saved value" : "made for you"}
            </p>
          )
        }

        if (setting.kind === "extension-origin") {
          return (
            <p key={setting.key} className="text-xs text-fg-muted">
              {setting.label} <code className="block break-all">chrome-extension://{setting.extensionId}</code>
            </p>
          )
        }

        const options = setting.kind === "boolean" ? ["true", "false"] : setting.choices
        const placeholder = set
          ? "Leave empty to keep the saved value"
          : setting.kind === "duration"
          ? "30s"
          : setting.kind === "url"
          ? "https://"
          : ""

        return (
          <div className="grid gap-1" key={setting.key}>
            <form.Field name={`values.${setting.key}`}>
              {(field) => {
                const error = fieldError(field.state.meta)

                const label = setting.label + (setting.required ? "" : " (optional)")
                if (options) {
                  return (
                    <Choice
                      label={label}
                      // An empty choice leaves the saved value as it is.
                      options={[
                        { id: "", name: set ? "Keep the saved value" : "Not set" },
                        ...options.map((option) => ({ id: option, name: names[option] ?? option }))
                      ]}
                      value={field.state.value ?? ""}
                      change={field.handleChange}
                      error={error}
                    />
                  )
                }

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>{label}</FieldLabel>
                    <Input
                      type={setting.kind === "secret" ? "password" : setting.kind === "url" ? "url" : "text"}
                      autoComplete="off"
                      maxLength={4096}
                      placeholder={placeholder}
                      value={field.state.value ?? ""}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                    {error && <FieldError role="alert">{error}</FieldError>}
                  </Field>
                )
              }}
            </form.Field>
            {set && !setting.required && (
              <form.Field name={`clear.${setting.key}`}>
                {(field) => (
                  <label className="mt-1 flex items-center gap-2 text-xs">
                    <Checkbox
                      checked={field.state.value ?? false}
                      onCheckedChange={(checked) => field.handleChange(checked === true)}
                    />{" "}
                    Clear saved value
                  </label>
                )}
              </form.Field>
            )}
          </div>
        )
      })}
    </>
  )

  return (
    <form
      noValidate
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      {children({ inputs })}
    </form>
  )
}
