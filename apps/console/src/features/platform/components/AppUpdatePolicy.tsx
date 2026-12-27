/**
 * When apps update on their own, for all of them and for one.
 * @stability unstable
 * @since 0.0.1
 */
import type { Request } from "@envoyos/protocol/Agent"
import type { UpdatePolicy } from "@envoyos/protocol/Updates"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { useFormat } from "@envoyos/ui/format-provider"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"

import { Choice } from "../../../components/Choice.tsx"
import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { AppUpdatesForm, type AppUpdatesValues, appUpdatesValues } from "../model/appUpdateOverrideForm.ts"

const modes = [
  { id: "manual", name: "Ask me first" },
  { id: "patch", name: "Install fixes" },
  { id: "stable", name: "Install every release" },
  { id: "beta", name: "Install betas too" },
  { id: "pinned", name: "Never update" }
]

const frequencies = [
  { id: "1", name: "Every hour" },
  { id: "6", name: "Every 6 hours" },
  { id: "12", name: "Every 12 hours" },
  { id: "24", name: "Every day" }
]

/**
 * The form of the update policy. Each app follows the default unless it has its own choice.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AppUpdatePolicy({ policy, apps, send, disabled }: {
  policy: typeof UpdatePolicy.Type
  apps: ReadonlyArray<{ readonly slug: string; readonly name: string }>
  send: (request: typeof Request.Type) => void
  disabled: boolean
}) {
  const format = useFormat()
  const defaultValues: typeof AppUpdatesValues.Encoded = appUpdatesValues(policy, apps.map(({ slug }) => slug))
  const form = useForm({
    defaultValues,
    validators: { onChange: Schema.toStandardSchemaV1(AppUpdatesForm) },
    onSubmit: ({ value }) => send({ action: "policy", policy: Schema.decodeSync(AppUpdatesForm)(value) })
  })
  const times = Array.from({ length: 24 }, (_, hour) => ({ id: String(hour), name: format.clock(hour * 60) }))

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="grid items-start gap-3 @min-[560px]:grid-cols-2">
        <form.Field name="mode">
          {(field) => (
            <Choice label="New versions" options={modes} value={field.state.value} change={field.handleChange} />
          )}
        </form.Field>
        <form.Field name="frequency">
          {(field) => (
            <Choice
              label="Check for them"
              options={frequencies}
              value={field.state.value}
              change={field.handleChange}
            />
          )}
        </form.Field>
        <form.Field name="hour">
          {(field) => (
            <Choice
              label="Install at"
              options={times}
              value={field.state.value}
              change={field.handleChange}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>
        <form.Field name="zone">
          {(field) => {
            const error = fieldError(field.state.meta)

            return (
              <Field invalid={!!error}>
                <FieldLabel>Time zone</FieldLabel>
                <TimeZoneSelect
                  className="h-8 w-full"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  change={field.handleChange}
                />
                {error && <FieldError role="alert">{error}</FieldError>}
              </Field>
            )
          }}
        </form.Field>
      </div>
      {apps.length > 0 && (
        <Disclosure label="Choose for one app">
          <ul className="grid gap-4">
            {apps.map(({ slug, name }, index) => (
              <li key={slug} className="grid gap-2">
                <span className="flex items-center gap-2 font-medium text-fg">
                  <AppMark app={slug} /> {name}
                </span>
                <div className="grid items-start gap-3 @min-[560px]:grid-cols-2">
                  <form.Field name={`overrides[${index}].mode`}>
                    {(field) => (
                      <Choice
                        label={"New versions of " + name}
                        labelHidden
                        options={[{ id: "", name: "Same as the rest" }, ...modes]}
                        value={field.state.value}
                        change={field.handleChange}
                      />
                    )}
                  </form.Field>
                  <form.Field name={`overrides[${index}].repository`}>
                    {(field) => {
                      const error = fieldError(field.state.meta)

                      return (
                        <Field invalid={!!error}>
                          <Input
                            aria-label={"GitHub repository of " + name}
                            value={field.state.value}
                            placeholder="GitHub owner/repository"
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.currentTarget.value)}
                          />
                          {error && <FieldError role="alert">{error}</FieldError>}
                        </Field>
                      )
                    }}
                  </form.Field>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-fg-muted">An app outside the catalog updates from its public GitHub repository.</p>
        </Disclosure>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="mr-auto text-xs text-fg-muted">An update that asks for more access always waits for you.</p>
        <Button type="submit" disabled={disabled}>Save</Button>
      </div>
    </form>
  )
}
