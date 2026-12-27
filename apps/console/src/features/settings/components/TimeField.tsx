/**
 * A time of day in a settings form, which holds it as "HH:MM" text.
 * @stability unstable
 * @since 0.0.1
 */
import { Field, FieldError } from "@envoyos/ui/field"
import { clockValue, parseClockValue } from "@envoyos/ui/format"
import { TimePicker } from "@envoyos/ui/time-picker"

/**
 * A labelled time picker in quarter-hour steps. A saved time between them stays selectable.
 * @internal
 */
export function TimeField({ label, value, change, error }: {
  label: string
  value: string
  change: (time: string) => void
  error?: string | undefined
}) {
  return (
    <Field className="grid min-w-0 gap-1.5" invalid={!!error}>
      <span>{label}</span>
      <TimePicker
        className="h-8 w-full"
        aria-label={label}
        value={parseClockValue(value) ?? null}
        onValueChange={(minutes) => change(clockValue(minutes))}
      />
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}
