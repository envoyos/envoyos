/**
 * Choose which channels get a copy of an app's alerts, and when.
 * @stability unstable
 * @since 0.0.1
 */
import { ChannelKind } from "@envoyos/protocol/Notifications"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import { useDeliveryRule } from "../hooks/useDeliveryRule.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"
import { channelLabel, weekdays } from "../model/schedule.ts"
import { FormDialog, SwitchLine } from "./FormDialog.tsx"
import { TimeField } from "./TimeField.tsx"

const whenever = "now"

const schedules = [
  { id: whenever, name: "Right away" },
  { id: "daily", name: "Once a day" },
  ...weekdays.map((day, index) => ({ id: String(index), name: "Every " + day }))
]

/**
 * A dialog for one delivery rule. An existing rule keeps the app and category it was made for.
 * @internal
 */
export function DeliveryRule({ initial, name, apps, existing, close, verified }: {
  initial?: Preference | undefined
  /** What the saved rule covers, such as "Drive". */
  name?: string | undefined
  /** The channel kinds that can receive alerts, once known. */
  verified: ReadonlySet<string> | undefined
  /** The apps a rule can cover, by ID. `*` is every app. */
  apps: ReadonlyMap<string, string>
  existing: ReadonlyArray<Preference>
  close: () => void
}) {
  const [expanded, expand] = useState(false)
  // Editing keeps the scope, so only a new rule can collide with a saved one.
  const { form, pending, failure } = useDeliveryRule({
    initial,
    quiet: false,
    existing: initial ? undefined : existing,
    receipt: "Rule saved",
    close
  })

  return (
    <FormDialog
      title={initial ? name ?? "Edit rule" : "Add a rule"}
      description="Every alert lands in your inbox. Choose where else it goes."
      action="Save"
      pending={pending}
      failure={failure}
      submit={() => void form.handleSubmit()}
      close={close}
    >
      {!initial && (
        <div className="grid gap-3 sm:grid-cols-2">
          <form.Field name="app">
            {(field) => (
              <Choice
                label="App"
                options={Array.from(apps, ([id, label]) => ({ id, name: label }))}
                value={field.state.value}
                change={field.handleChange}
              />
            )}
          </form.Field>
          <form.Field name="category">
            {(field) => {
              const error = fieldError(field.state.meta)

              return (
                <Field className="grid min-w-0 content-start gap-1.5" invalid={!!error}>
                  <FieldLabel>Kind of alert</FieldLabel>
                  <Input
                    value={field.state.value}
                    placeholder="All kinds"
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  {error && <FieldError role="alert">{error}</FieldError>}
                </Field>
              )
            }}
          </form.Field>
        </div>
      )}
      <form.Field name="channels">
        {(field) => {
          const missing = verified ? field.state.value.filter((kind) => !verified.has(kind)) : []

          return (
            <fieldset className="min-w-0">
              <legend className="mb-1.5">Also send to</legend>
              <div className="flex flex-wrap gap-1.5">
                {ChannelKind.literals.map((kind) => {
                  const enabled = field.state.value.includes(kind)

                  return (
                    <Button
                      key={kind}
                      type="button"
                      aria-pressed={enabled}
                      variant={enabled ? "primary" : "secondary"}
                      onClick={() =>
                        field.handleChange(
                          enabled ? field.state.value.filter((item) => item !== kind) : [...field.state.value, kind]
                        )}
                    >
                      {channelLabel(kind)}
                    </Button>
                  )
                })}
              </div>
              {missing.length > 0 && (
                <p role="status" className="mt-2 text-xs text-warning-fg">
                  {missing.map(channelLabel).join(" and ")} {missing.length > 1 ? "are" : "is"} not connected yet.
                </p>
              )}
            </fieldset>
          )
        }}
      </form.Field>
      <form.Subscribe selector={(state) => [state.values.digest, state.values.weekday] as const}>
        {([grouped, weekday]) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice
              label="When"
              options={schedules}
              value={grouped ? weekday : whenever}
              change={(next) => {
                form.setFieldValue("digest", next !== whenever)
                const day = schedules.find((item) => item.id === next && item.id !== whenever)
                if (day) form.setFieldValue("weekday", day.id as typeof weekday)
              }}
            />
            {grouped && (
              <form.Field name="at">
                {(field) => <TimeField label="At" value={field.state.value} change={field.handleChange} />}
              </form.Field>
            )}
          </div>
        )}
      </form.Subscribe>
      <form.Subscribe
        selector={(state) =>
          [
            state.values.quiet,
            // A rejected field must be on screen, so its error is never hidden.
            [state.fieldMeta.limit, state.fieldMeta.timezone, state.fieldMeta.end].some((meta) =>
              !!meta && !!fieldError(meta)
            )
          ] as const}
      >
        {([quiet, rejected]) => (
          <Disclosure label="More options" open={expanded || rejected} onOpenChange={expand}>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["limit", "timezone"] as const).map((key) => (
                <form.Field key={key} name={key}>
                  {(field) => {
                    const error = fieldError(field.state.meta)

                    return (
                      <Field className="grid min-w-0 content-start gap-1.5" invalid={!!error}>
                        {key === "limit" ?
                          (
                            <>
                              <FieldLabel>Most per day</FieldLabel>
                              <Input
                                inputMode="numeric"
                                placeholder="No limit"
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(event) => field.handleChange(event.target.value)}
                              />
                              {!error && <FieldDescription>Per app, kind and channel.</FieldDescription>}
                            </>
                          ) :
                          (
                            <>
                              <span>Time zone</span>
                              <TimeZoneSelect
                                className="h-8 w-full"
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                change={field.handleChange}
                              />
                            </>
                          )}
                        {error && <FieldError role="alert">{error}</FieldError>}
                      </Field>
                    )
                  }}
                </form.Field>
              ))}
            </div>
            <form.Field name="quiet">
              {(field) => (
                <SwitchLine label="Quiet hours">
                  <Switch
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked === true)}
                  />
                </SwitchLine>
              )}
            </form.Field>
            {quiet && (
              <div className="grid grid-cols-2 gap-3">
                {(["start", "end"] as const).map((key) => (
                  <form.Field key={key} name={key}>
                    {(field) => (
                      <TimeField
                        label={key === "start" ? "From" : "Until"}
                        value={field.state.value}
                        change={field.handleChange}
                        error={fieldError(field.state.meta)}
                      />
                    )}
                  </form.Field>
                ))}
              </div>
            )}
            <form.Field name="urgent">
              {(field) => (
                <SwitchLine label="Send urgent alerts right away">
                  <Switch
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked === true)}
                  />
                </SwitchLine>
              )}
            </form.Field>
          </Disclosure>
        )}
      </form.Subscribe>
    </FormDialog>
  )
}
