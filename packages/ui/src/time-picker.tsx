/**
 * Select local time in minutes after midnight.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback, useMemo, useState } from "react"

import { useFormat } from "./format-provider.tsx"
import { clockValue, type HourCycle, makeFormat, parseClockValue } from "./format.ts"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { Select, SelectContent, SelectItem, SelectTrigger, type SelectTriggerProps } from "./select.tsx"

const DAY_MINUTES = 24 * 60

/**
 * A controlled local time, with optional availability and per-time restrictions.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface TimePickerProps {
  /** The time chosen, in minutes after midnight; `null` before one is. */
  readonly value: number | null
  readonly onValueChange: (minutes: number) => void
  /** Positive whole minutes between options. Missing or invalid steps default to 15. */
  readonly step?: number
  /** Times that can't be chosen (past, or too late), in minutes after midnight. They stay listed, dimmed. */
  readonly isDisabled?: (minutes: number) => boolean
  /** How good each time is, 0 to 1: a short bar beside each time, fuller for the better ones. */
  readonly shading?: (minutes: number) => number
  /** The clock times are named on. Defaults to the `FormatProvider`'s clock, which is 24-hour unless set. */
  readonly hourCycle?: HourCycle
  readonly placeholder?: string
  readonly size?: SelectTriggerProps["size"]
  readonly disabled?: boolean
  readonly "aria-label"?: string
  readonly className?: string
}

// A bar as long as `share` of its track, so an option can show how good a time is at a glance.
function Shade({ share }: { readonly share: number }) {
  const fill = useMemo(() => ({ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }), [share])

  return (
    <span aria-hidden="true" className="relative ms-auto h-1.5 w-8 shrink-0 overflow-hidden rounded-full bg-field-2">
      <span className={cn("absolute inset-y-0 start-0 rounded-full bg-accent", share <= 0 && "hidden")} style={fill} />
    </span>
  )
}

const minutes = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, "0"))

/**
 * A time of day from a list, on a 24-hour clock ("21:30") unless `hourCycle` says otherwise, every `step` minutes (15
 * by default). A value between steps is listed too, so it shows as chosen. Times
 * `isDisabled` refuses stay in the list, dimmed, so the day's shape doesn't shift. A popover on desktop, a sheet on
 * small touch screens. With `shading`, each time has a short bar saying how good it is.
 * A one-minute step without restrictions or shading uses separate hour and minute fields.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimePicker({
  value,
  onValueChange,
  step,
  isDisabled,
  shading,
  hourCycle,
  placeholder,
  size,
  disabled,
  "aria-label": ownLabel,
  className
}: TimePickerProps) {
  const labels = useUiLabels()
  const label = ownLabel ?? labels.time ?? "Time"
  const interval = step !== undefined && Number.isSafeInteger(step) && step > 0 ? step : 15
  // Keep 1,440 options out of the menu unless each time needs its own availability.
  const split = interval === 1 && !isDisabled && !shading
  // Minutes past the end of the day wrap to the next one, so 1440 reads as midnight, not 24:00.
  const current = value === null ? null : (value % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES
  const shared = useFormat()
  const format = useMemo(
    () =>
      hourCycle === undefined || hourCycle === shared.settings.hourCycle ?
        shared :
        makeFormat({ ...shared.settings, hourCycle }),
    [hourCycle, shared]
  )
  const hours = useMemo(
    () => Array.from({ length: 24 }, (_, index) => format.clock(index * 60, { hourOnly: true })),
    [format]
  )
  const times = useMemo(() => {
    if (split) return []

    const grid = Array.from({ length: Math.ceil(DAY_MINUTES / interval) }, (_, index) => index * interval)

    return current === null || current % interval === 0 ? grid : [...grid, current].sort((a, b) => a - b)
  }, [current, interval, split])
  // With no value yet, split mode holds the half chosen first, so picking a minute never invents the hour.
  type ClockPart = { readonly hour?: number | undefined; readonly minute?: number | undefined }
  const [partial, setPartial] = useState<ClockPart>({})
  const change = useCallback((key: string | null) => {
    const minutes = key === null ? undefined : parseClockValue(key)
    if (minutes !== undefined) onValueChange(minutes)
  }, [onValueChange])

  if (split) {
    const hour = current === null ? partial.hour : Math.floor(current / 60)
    const minute = current === null ? partial.minute : current % 60
    const choose = (next: ClockPart) => {
      const chosen = { hour, minute, ...next }
      if (chosen.hour === undefined || chosen.minute === undefined) {
        setPartial(chosen)

        return
      }
      setPartial({})
      onValueChange(chosen.hour * 60 + chosen.minute)
    }

    return (
      <div role="group" aria-label={label} className={cn("grid grid-cols-2 gap-1.5 tabular-nums", className)}>
        <Select<string>
          presentation="auto"
          disabled={!!disabled}
          value={hour === undefined ? null : String(hour)}
          onValueChange={(next) => {
            if (next !== null) choose({ hour: Number(next) })
          }}
        >
          <SelectTrigger
            aria-label={labels.hourOf?.(label) ?? label + " hour"}
            placeholder={placeholder ?? labels.time ?? "Time"}
            size={size ?? "md"}
          />
          <SelectContent>
            {hours.map((text, index) => <SelectItem key={text} value={String(index)} label={text}>{text}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select<string>
          presentation="auto"
          disabled={!!disabled}
          value={minute === undefined ? null : String(minute)}
          onValueChange={(next) => {
            if (next !== null) choose({ minute: Number(next) })
          }}
        >
          <SelectTrigger
            aria-label={labels.minuteOf?.(label) ?? label + " minute"}
            placeholder={labels.minutes ?? "Minutes"}
            size={size ?? "md"}
          />
          <SelectContent>
            {minutes.map((text, index) => (
              <SelectItem key={text} value={String(index)} label={labels.minuteOption?.(text) ?? text + " min"}>
                {text}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  return (
    <Select<string>
      value={current === null ? null : clockValue(current)}
      onValueChange={change}
      presentation="auto"
      {...(disabled === undefined ? {} : { disabled })}
    >
      <SelectTrigger
        aria-label={label}
        placeholder={placeholder ?? labels.time ?? "Time"}
        {...(size === undefined ? {} : { size })}
        {...(className === undefined ? {} : { className })}
      />
      <SelectContent>
        {times.map((minutes) => (
          <SelectItem
            key={minutes}
            value={clockValue(minutes)}
            label={format.clock(minutes)}
            disabled={isDisabled?.(minutes) ?? false}
            className="tabular"
          >
            {shading === undefined ? format.clock(minutes) : (
              <span className="flex items-center gap-3">
                {format.clock(minutes)}
                <Shade share={shading(minutes)} />
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
