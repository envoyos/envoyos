/**
 * Optional restrictions and local wall time for an app's account access.
 * @stability unstable
 * @since 0.0.1
 */
import type { BindingPolicy } from "@envoyos/protocol/Integrations"
import {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger
} from "@envoyos/ui/date-picker"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { InfoTip } from "@envoyos/ui/info-tip"
import { Input } from "@envoyos/ui/input"
import { NumberInput } from "@envoyos/ui/number-input"
import { Switch } from "@envoyos/ui/switch"
import { TimePicker } from "@envoyos/ui/time-picker"
import { type ReactNode, useState } from "react"

const localDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

/**
 * The limits the access dialog's form holds as text.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LimitName = "inputFields" | "outputFields" | "destinations"

/**
 * One form field as the limits section renders it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LimitField<Value> {
  readonly value: Value
  readonly error: string | undefined
  readonly change: (value: Value) => void
  readonly blur: () => void
}

// Unix milliseconds as text, empty for no expiry, or `invalid` when the pickers name no local time.
function expiryText(enabled: boolean, day: string | null, minutes: number) {
  if (!enabled) return ""
  if (!day) return "invalid"

  const date = new Date(day + "T00:00")
  date.setMinutes(minutes)

  return Number.isFinite(date.getTime()) && localDay(date) === day &&
      date.getHours() * 60 + date.getMinutes() === minutes
    ? String(date.getTime())
    : "invalid"
}

function TextLimit({ label, tip, field }: { label: string; tip?: ReactNode; field: LimitField<string> }) {
  return (
    <Field invalid={!!field.error} className="min-w-0">
      <span className="flex min-h-5 items-center gap-1">
        <FieldLabel>{label}</FieldLabel>
        {tip}
      </span>
      <Input
        placeholder="Everything"
        value={field.value}
        onBlur={field.blur}
        onChange={(event) => field.change(event.currentTarget.value)}
      />
      {field.error && <FieldError role="alert">{field.error}</FieldError>}
    </Field>
  )
}

/**
 * The daily limit, end date and field restrictions of one grant. `field` renders a text field, and `onExpiry` receives
 * the end as Unix milliseconds text, empty for none or `invalid`. `destinations` adds the recipients an app that sends
 * mail may write to.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingLimits({ policy, destinations, daily, field, onExpiry, expiryError }: {
  policy: typeof BindingPolicy.Type | undefined
  destinations: boolean
  daily: LimitField<number | null>
  field: (name: LimitName, render: (field: LimitField<string>) => ReactNode) => ReactNode
  onExpiry: (expiresAt: string) => void
  expiryError: string | undefined
}) {
  const expiry = policy?.expiresAt ? new Date(policy.expiresAt) : null
  const [enabled, setEnabled] = useState(!!expiry)
  const [day, setDay] = useState(expiry ? localDay(expiry) : null)
  const [minutes, setMinutes] = useState(expiry ? expiry.getHours() * 60 + expiry.getMinutes() : 12 * 60)

  const now = new Date()
  const today = localDay(now)

  function expire(next: { enabled?: boolean; day?: string | null; minutes?: number }) {
    const state = { enabled, day, minutes, ...next }
    if (next.enabled !== undefined) setEnabled(next.enabled)
    if (next.day !== undefined) setDay(next.day)
    if (next.minutes !== undefined) setMinutes(next.minutes)
    onExpiry(expiryText(state.enabled, state.day, state.minutes))
  }

  return (
    <>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span aria-hidden="true">Requests per day</span>
        <NumberInput
          className="w-40"
          aria-label="Requests per day"
          aria-invalid={!!daily.error}
          min={1}
          max={2147483647}
          placeholder="No limit"
          value={daily.value}
          onValueChange={(value) => daily.change(value)}
        />
      </div>
      {daily.error && <p role="alert" className="text-xs text-danger-fg">{daily.error}</p>}
      <label className="flex min-h-8 cursor-pointer items-center justify-between gap-3">
        Stop on a date
        <Switch checked={enabled} onCheckedChange={(checked) => expire({ enabled: checked })} />
      </label>
      {enabled && (
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
          <DatePicker
            className="max-w-none"
            value={day}
            min={today}
            onValueChange={(date) => expire({ day: typeof date === "string" ? date : null })}
          >
            <DatePickerInput aria-label="End date" placeholder="Choose a date" />
            <DatePickerClear aria-label="Clear end date" />
            <DatePickerTrigger aria-label="Choose end date" />
            <DatePickerContent align="start" />
          </DatePicker>
          <TimePicker
            className="w-full"
            aria-label="End time"
            step={minutes % 15 ? 1 : 15}
            value={minutes}
            onValueChange={(value) => expire({ minutes: value })}
            isDisabled={(value) => day === today && value <= now.getHours() * 60 + now.getMinutes()}
          />
          {expiryError && <p role="alert" className="col-span-2 text-xs text-danger-fg">{expiryError}</p>}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {field("inputFields", (input) => (
          <TextLimit
            label="Can send"
            field={input}
            tip={
              <InfoTip label="About field limits">
                <p>
                  Field names, separated by commas. Leave it empty to allow everything, or enter a dash for nothing.
                </p>
              </InfoTip>
            }
          />
        ))}
        {field("outputFields", (output) => <TextLimit label="Can see" field={output} />)}
      </div>
      {destinations && field("destinations", (recipients) => <TextLimit label="Can email" field={recipients} />)}
    </>
  )
}
