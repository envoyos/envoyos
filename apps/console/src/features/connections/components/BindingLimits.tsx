/**
 * Optional restrictions and local wall time for an app's account access.
 * @stability unstable
 * @since 0.0.1
 */
import type { bindingPolicy } from "@envoyos/protocol/Integrations"
import {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger
} from "@envoyos/ui/date-picker"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { ChevronRightIcon, ClockIcon, GaugeIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { TimePicker } from "@envoyos/ui/time-picker"
import { type ReactNode, useState } from "react"

const lists = [
  ["inputFields", "Input fields"],
  ["outputFields", "Output fields"],
  ["destinations", "Recipient emails"]
] as const

const localDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

/**
 * A limit the access dialog's form holds as text.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LimitName = "daily" | (typeof lists)[number][0]

/**
 * One form field as the limits section renders it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LimitField {
  readonly value: string
  readonly error: string | undefined
  readonly change: (value: string) => void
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

/**
 * The daily limit, expiry and field restrictions of one grant. `field` renders a form field, and `onExpiry` receives
 * the expiry as Unix milliseconds text, empty for none or `invalid`. The restrictions open by themselves once
 * recipient emails apply.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingLimits({ policy, destinations, field, onExpiry, expiryError }: {
  policy: typeof bindingPolicy.Type | undefined
  destinations: boolean
  field: (name: LimitName, render: (field: LimitField) => ReactNode) => ReactNode
  onExpiry: (expiresAt: string) => void
  expiryError: string | undefined
}) {
  const expiry = policy?.expiresAt ? new Date(policy.expiresAt) : null
  const [enabled, setEnabled] = useState(!!expiry)
  const [day, setDay] = useState(expiry ? localDay(expiry) : null)
  const [minutes, setMinutes] = useState(expiry ? expiry.getHours() * 60 + expiry.getMinutes() : 12 * 60)
  const [open, setOpen] = useState(!!policy?.inputFields || !!policy?.outputFields || destinations)
  const [recipients, setRecipients] = useState(destinations)

  const now = new Date()
  const today = localDay(now)

  if (destinations !== recipients) {
    setRecipients(destinations)
    if (destinations) setOpen(true)
  }

  function expire(next: { enabled?: boolean; day?: string | null; minutes?: number }) {
    const state = { enabled, day, minutes, ...next }
    if (next.enabled !== undefined) setEnabled(next.enabled)
    if (next.day !== undefined) setDay(next.day)
    if (next.minutes !== undefined) setMinutes(next.minutes)
    onExpiry(expiryText(state.enabled, state.day, state.minutes))
  }

  return (
    <section className="grid gap-3 border-t border-hairline pt-4">
      <label className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <GaugeIcon className="text-icon" size={16} />Daily call limit (UTC)
        </span>
        {field("daily", (daily) => (
          <Input
            type="number"
            min={1}
            max={2147483647}
            className="w-32"
            aria-invalid={!!daily.error}
            value={daily.value}
            onBlur={daily.blur}
            onChange={(event) => daily.change(event.currentTarget.value)}
            placeholder="Unlimited"
          />
        ))}
      </label>
      {field("daily", (daily) => daily.error && <p role="alert" className="text-xs text-danger">{daily.error}</p>)}
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <ClockIcon className="text-icon" size={16} />Set expiration
        </span>
        <Switch checked={enabled} onCheckedChange={(checked) => expire({ enabled: checked })} />
      </label>
      {enabled && (
        <div className="grid gap-3 rounded-lg bg-panel p-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
          <div className="grid min-w-0 gap-1.5">
            <span className="text-xs text-fg-muted">Expiration date</span>
            <DatePicker
              className="max-w-none"
              value={day}
              min={today}
              onValueChange={(date) => expire({ day: typeof date === "string" ? date : null })}
            >
              <DatePickerInput aria-label="Expiration date" placeholder="Choose date" />
              <DatePickerClear aria-label="Clear expiration date" />
              <DatePickerTrigger aria-label="Choose expiration date" />
              <DatePickerContent align="start" />
            </DatePicker>
          </div>
          <div className="grid gap-1.5">
            <span className="text-xs text-fg-muted">Local time</span>
            <TimePicker
              className="w-full"
              aria-label="Expiration time"
              step={minutes % 15 ? 1 : 15}
              value={minutes}
              onValueChange={(value) => expire({ minutes: value })}
              isDisabled={(value) => day === today && value <= now.getHours() * 60 + now.getMinutes()}
            />
          </div>
          {expiryError && <p role="alert" className="text-xs text-danger sm:col-span-2">{expiryError}</p>}
        </div>
      )}
      <details className="group" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className="focus-ring flex cursor-pointer list-none items-center gap-2 rounded-sm">
          <SlidersHorizontalIcon className="text-icon" size={16} />
          Field and recipient restrictions
          <ChevronRightIcon size={14} className="ml-auto text-icon group-open:rotate-90" />
        </summary>
        <p className="my-3 text-xs text-fg-muted">
          Separate values with commas. Leave blank to allow all. Enter a dash to block all input or output fields.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {lists.map(([key, label]) =>
            key !== "destinations" || destinations ?
              (
                <div key={key}>
                  {field(key, (list) => (
                    <Field invalid={!!list.error}>
                      <FieldLabel>{label}</FieldLabel>
                      <Input
                        placeholder="Allow all"
                        value={list.value}
                        onBlur={list.blur}
                        onChange={(event) => list.change(event.currentTarget.value)}
                      />
                      {list.error && <FieldError role="alert">{list.error}</FieldError>}
                    </Field>
                  ))}
                </div>
              ) :
              null
          )}
        </div>
      </details>
    </section>
  )
}
