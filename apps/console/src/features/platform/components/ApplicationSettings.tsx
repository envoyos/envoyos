/**
 * Collect publisher-declared settings without sending stored values back to the browser.
 * @stability unstable
 * @since 0.0.1
 */
import type { Managed } from "@envoyos/protocol/Agent"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import type { ReactNode } from "react"

import { fieldError } from "../../../lib/fieldError.ts"
import { applicationSettingsForm, applicationSettingsValues } from "../model/applicationSettings.ts"

type Fields = typeof Managed.Type["fields"]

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
  children: (parts: { inputs: ReactNode; canSubmit: boolean }) => ReactNode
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
                <FieldLabel>Verify the publisher independently and enter its fingerprint</FieldLabel>
                <Input
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                />
                {error && <FieldError role="alert">{error}</FieldError>}
              </Field>
            )
          }}
        </form.Field>
      )}
      {fields.map((setting) => {
        const set = configured.includes(setting.key)

        if (setting.generated) {
          return (
            <p key={setting.key}>
              <span className="block font-medium">{setting.label}</span>
              {set ? "Keep the existing secret" : "Generated at installation"}
            </p>
          )
        }

        if (setting.kind === "extension-origin") {
          return (
            <div key={setting.key} className="grid gap-1">
              <p>
                <span className="block font-medium">{setting.label}</span>
                <code className="break-all">chrome-extension://{setting.extensionId}</code>
              </p>
              {setting.key === "TIDE_EXTENSION_ORIGIN" && (
                <p className="text-xs text-fg-muted">
                  Unpack the verified extension.zip for this release. Use Load unpacked in chrome://extensions and check
                  the ID. In Tide, open Settings, then Devices. Choose Pair the extension and enter your Tide address
                  and one-time code in the extension popup.
                </p>
              )}
            </div>
          )
        }

        const options = setting.kind === "boolean" ? ["true", "false"] : setting.choices
        const placeholder = set
          ? "Leave blank to keep current value"
          : setting.kind === "duration"
          ? "30s"
          : setting.kind

        return (
          <div className="grid gap-1" key={setting.key}>
            <form.Field name={`values.${setting.key}`}>
              {(field) => {
                const error = fieldError(field.state.meta)

                return (
                  <Field invalid={!!error}>
                    <FieldLabel>{setting.label}{setting.required ? " (required)" : ""}</FieldLabel>
                    {options ?
                      (
                        <NativeSelect
                          value={field.state.value ?? ""}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                        >
                          <option value="">{placeholder}</option>
                          {options.map((choice) => <option key={choice}>{choice}</option>)}
                        </NativeSelect>
                      ) :
                      (
                        <Input
                          type={setting.kind === "secret" ? "password" : setting.kind === "url" ? "url" : "text"}
                          autoComplete="off"
                          maxLength={4096}
                          placeholder={placeholder}
                          value={field.state.value ?? ""}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.currentTarget.value)}
                        />
                      )}
                    {error && <FieldError role="alert">{error}</FieldError>}
                  </Field>
                )
              }}
            </form.Field>
            {set && !setting.required && (
              <form.Field name={`clear.${setting.key}`}>
                {(field) => (
                  <label className="flex items-center gap-2">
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
      className={className}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(state) => state.canSubmit}>
        {(canSubmit) => children({ inputs, canSubmit })}
      </form.Subscribe>
    </form>
  )
}
