/**
 * Create or edit one delivery rule, or the default quiet hours.
 * @stability unstable
 * @since 0.0.1
 */
import { ChannelKind } from "@envoyos/protocol/Notifications"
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
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { Switch } from "@envoyos/ui/switch"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useMemo } from "react"

import { TimeZoneSelect } from "../../../components/TimeZoneSelect.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { saveRule, scopeKey } from "../atoms/delivery.ts"
import { deliveryRuleForm, deliveryRuleValues, type Preference } from "../model/deliveryRuleForm.ts"
import { channelLabel, weekdays } from "../model/schedule.ts"

function ClockField({ label, value, change }: { label: string; value: string; change: (time: string) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs text-fg-muted">{label}</legend>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        {(["hour", "minute"] as const).map((part, index) => (
          <Select<string>
            key={part}
            value={value.split(":")[index] ?? ""}
            onValueChange={(next) => {
              if (next === null) return

              const parts = value.split(":")
              parts[index] = next

              change(parts.join(":"))
            }}
          >
            {index === 1 && <span aria-hidden="true">:</span>}
            <SelectTrigger aria-label={label + " " + part} className="w-full min-w-0 tabular-nums" />
            <SelectContent>
              {Array.from({ length: index === 0 ? 24 : 60 }, (_, step) => {
                const number = String(step).padStart(2, "0")

                return <SelectItem key={number} value={number}>{number}</SelectItem>
              })}
            </SelectContent>
          </Select>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * The rule dialog. `existing` holds the saved rules, so a new rule cannot repeat a scope. `quiet` opens the default
 * scope's quiet hours. A failed save keeps the draft.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeliveryRule({ initial, quiet, apps, existing, close, verified }: {
  initial?: Preference | undefined
  quiet: boolean
  verified: ReadonlySet<string> | undefined
  apps: ReadonlyMap<string, string>
  existing: ReadonlyArray<Preference>
  close: () => void
}) {
  const { notify } = useScreen()
  const save = useWrite(saveRule(initial ? scopeKey(initial) : quiet ? "*/*" : "new"))

  const defaults = deliveryRuleValues(initial, quiet, Intl.DateTimeFormat().resolvedOptions().timeZone)
  // Editing keeps the scope, so only a new rule can collide with a saved one.
  const schema = useMemo(() => deliveryRuleForm(initial || quiet ? undefined : existing), [initial, quiet, existing])
  const form = useForm({
    defaultValues: defaults,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      save.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (exit._tag !== "Success") return

        notify("Delivery rule saved")
        close()
      })
  })

  const pending = save.pending

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close()
      }}
    >
      <DialogContent className="sm:w-[490px]" showClose={!pending}>
        <DialogHeader>
          <DialogTitle>{quiet ? "Quiet hours" : initial ? "Edit delivery rule" : "New delivery rule"}</DialogTitle>
          <DialogDescription>
            {quiet
              ? "Quiet hours mute scheduled deliveries. Alerts still arrive in Inbox."
              : "Alerts always go to Inbox. Choose which channels get a copy."}
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
            {!quiet && (
              <div className="grid gap-3 sm:grid-cols-2">
                <form.Field name="app">
                  {(field) => (
                    <Field className="min-w-0">
                      <FieldLabel>Application</FieldLabel>
                      <Select<string>
                        disabled={!!initial}
                        value={field.state.value}
                        onValueChange={(next) => next && field.handleChange(next)}
                      >
                        <SelectTrigger className="h-8 w-full" aria-label="Application">
                          <span className="truncate">{apps.get(field.state.value) ?? field.state.value}</span>
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from(apps, ([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </form.Field>
                <form.Field name="category">
                  {(field) => (
                    <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>Category</FieldLabel>
                      <Input
                        disabled={!!initial}
                        value={field.state.value}
                        placeholder="All categories"
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              </div>
            )}
            <form.Field name="channels">
              {(field) => (
                <fieldset className="min-w-0">
                  <legend className="mb-2">Channels</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {ChannelKind.literals.map((kind) => {
                      const enabled = field.state.value.includes(kind)

                      return (
                        <Button
                          key={kind}
                          type="button"
                          size="sm"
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
                  {verified && field.state.value.some((kind) => !verified.has(kind)) && (
                    <p role="status" className="mt-2 text-xs text-warning-fg">
                      No verified destination for{" "}
                      {field.state.value.filter((kind) => !verified.has(kind)).map(channelLabel).join(", ")}. Connect a
                      channel to receive these copies.
                    </p>
                  )}
                  {!field.state.value.length && (
                    <p className="mt-2 text-xs text-fg-muted">Inbox only. Scheduled deliveries stay muted.</p>
                  )}
                </fieldset>
              )}
            </form.Field>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["timezone", "limit"] as const).map((name) => (
                <form.Field key={name} name={name}>
                  {(field) => (
                    <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                      <FieldLabel>{name === "timezone" ? "Time zone" : "Limit per 24 hours"}</FieldLabel>
                      {name === "timezone" ?
                        (
                          <TimeZoneSelect
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            change={field.handleChange}
                          />
                        ) :
                        (
                          <Input
                            inputMode="numeric"
                            placeholder="Unlimited"
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.target.value)}
                          />
                        )}
                      {fieldError(field.state.meta) && (
                        <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                      )}
                    </Field>
                  )}
                </form.Field>
              ))}
              <p className="col-span-full text-xs text-fg-muted">
                Limits apply separately to each app, category and destination.
              </p>
            </div>
            <form.Subscribe
              selector={(state) => [state.values.quiet, state.values.digest, state.values.timezone] as const}
            >
              {([quietHours, digest, zone]) => (
                <div className="grid gap-3 border-t border-hairline pt-3">
                  {!quiet && (
                    <form.Field name="quiet">
                      {(field) => (
                        <label className="flex items-center justify-between">
                          Quiet hours<Switch
                            checked={field.state.value}
                            onCheckedChange={(checked) => field.handleChange(checked === true)}
                          />
                        </label>
                      )}
                    </form.Field>
                  )}
                  {quietHours && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(["start", "end"] as const).map((name) => (
                        <form.Field key={name} name={name}>
                          {(field) => (
                            <Field className="min-w-0" invalid={!!fieldError(field.state.meta)}>
                              <ClockField
                                label={name === "start" ? "From" : "Until"}
                                value={field.state.value}
                                change={field.handleChange}
                              />
                              {fieldError(field.state.meta) && (
                                <FieldError role="alert">{fieldError(field.state.meta)}</FieldError>
                              )}
                            </Field>
                          )}
                        </form.Field>
                      ))}
                      {zone.trim() && (
                        <p className="col-span-full text-xs text-fg-muted">Times are in {zone.trim()}.</p>
                      )}
                    </div>
                  )}
                  <form.Field name="digest">
                    {(field) => (
                      <label className="flex items-center justify-between">
                        Group into a digest<Switch
                          checked={field.state.value}
                          onCheckedChange={(checked) => field.handleChange(checked === true)}
                        />
                      </label>
                    )}
                  </form.Field>
                  {digest && (
                    <div className="grid items-end gap-3 sm:grid-cols-2">
                      <form.Field name="weekday">
                        {(field) => (
                          <div className="grid gap-1.5 text-xs">
                            <span className="text-fg-muted">Frequency</span>
                            <Select<typeof field.state.value>
                              value={field.state.value}
                              onValueChange={(next) => next && field.handleChange(next)}
                            >
                              <SelectTrigger className="w-full" aria-label="Frequency">
                                {field.state.value === "daily" ? "Every day" : weekdays[Number(field.state.value)]}
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="daily">Every day</SelectItem>
                                {weekdays.map((day, i) => <SelectItem key={day} value={String(i)}>{day}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </form.Field>
                      <form.Field name="at">
                        {(field) => (
                          <ClockField label="Send at" value={field.state.value} change={field.handleChange} />
                        )}
                      </form.Field>
                    </div>
                  )}
                  {(quietHours || digest) && (
                    <form.Field name="urgent">
                      {(field) => (
                        <label className="flex items-center justify-between">
                          Send urgent alerts immediately<Switch
                            checked={field.state.value}
                            onCheckedChange={(checked) => field.handleChange(checked === true)}
                          />
                        </label>
                      )}
                    </form.Field>
                  )}
                </div>
              )}
            </form.Subscribe>
            {save.result._tag === "Failure" && !pending && (
              <p role="alert" className="text-danger">
                {failureMessage(save.result) ?? "Couldn’t save the rule. Check your connection and try again."}
              </p>
            )}
          </DialogBody>
          <DialogFooter className="flex-row justify-end border-t border-hairline pt-3 pb-4">
            <DialogClose size="md" disabled={pending}>Cancel</DialogClose>
            <Button type="submit" loading={pending} disabled={pending}>
              {quiet ? "Set quiet hours" : "Save rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
