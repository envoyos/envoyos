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
import { ChevronRightIcon, ClockIcon, GaugeIcon, SlidersHorizontalIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Switch } from "@envoyos/ui/switch"
import { TimePicker } from "@envoyos/ui/time-picker"
import { useState } from "react"

const lists = [
  ["inputFields", "Input fields"],
  ["outputFields", "Output fields"],
  ["destinations", "Recipient emails"]
] as const

const localDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

/** @internal */
export function readLimits(form: FormData) {
  const daily = form.get("daily")
  const fields = Object.fromEntries(lists.flatMap(([key]) => {
    const value = String(form.get(key) ?? "").trim()
    return value ? [[key, value === "-" ? [] : value.split(/[,\s]+/)]] : []
  }))
  const policy = { ...fields, ...(daily && { dailyCalls: Number(daily) }) }
  if (!form.has("expiryDay")) return policy

  const day = String(form.get("expiryDay"))
  const minutes = Number(form.get("expiryTime"))
  const date = new Date(day + "T00:00")
  date.setMinutes(minutes)

  if (
    !day || !Number.isFinite(date.getTime()) || localDay(date) !== day ||
    date.getHours() * 60 + date.getMinutes() !== minutes
  ) return undefined

  return { ...policy, expiresAt: date.getTime() }
}

/** @internal */
export function BindingLimits({ policy, destinations }: {
  policy: typeof bindingPolicy.Type | undefined
  destinations: boolean
}) {
  const expiry = policy?.expiresAt ? new Date(policy.expiresAt) : null
  const [enabled, setEnabled] = useState(!!expiry)
  const [day, setDay] = useState(expiry ? localDay(expiry) : null)
  const [minutes, setMinutes] = useState(expiry ? expiry.getHours() * 60 + expiry.getMinutes() : 12 * 60)
  const now = new Date()
  const today = localDay(now)

  return (
    <section className="grid gap-3 border-t border-hairline pt-4">
      <label className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <GaugeIcon className="text-icon" size={16} />Daily call limit (UTC)
        </span>
        <Input
          type="number"
          min={1}
          max={2147483647}
          name="daily"
          className="w-32"
          defaultValue={String(policy?.dailyCalls ?? "")}
          placeholder="Unlimited"
        />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <ClockIcon className="text-icon" size={16} />Set expiration
        </span>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </label>
      {enabled && (
        <div className="grid gap-3 rounded-lg bg-panel p-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
          <div className="grid min-w-0 gap-1.5">
            <span className="text-xs text-fg-muted">Expiration date</span>
            <DatePicker
              className="max-w-none"
              value={day}
              min={today}
              onValueChange={(date) => setDay(typeof date === "string" ? date : null)}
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
              onValueChange={setMinutes}
              isDisabled={(value) => day === today && value <= now.getHours() * 60 + now.getMinutes()}
            />
          </div>
          <input type="hidden" name="expiryDay" value={day ?? ""} />
          <input type="hidden" name="expiryTime" value={minutes} />
        </div>
      )}
      <details className="group" open={!!policy?.inputFields || !!policy?.outputFields || destinations}>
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
                <label key={key} className="grid gap-1.5">
                  {label}
                  <Input
                    name={key}
                    placeholder="Allow all"
                    defaultValue={policy?.[key]?.length === 0 ? "-" : policy?.[key]?.join(", ") ?? ""}
                  />
                </label>
              ) :
              null
          )}
        </div>
      </details>
    </section>
  )
}
