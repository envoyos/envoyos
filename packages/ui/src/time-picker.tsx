/**
 * Select local time in minutes after midnight.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback, useMemo } from "react"

import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"

import { Select, SelectContent, SelectItem, SelectTrigger, type SelectTriggerProps } from "./select.tsx"

const DAY_MINUTES = 24 * 60

/** `minutes` after midnight as a 24-hour key: `"21:30"`. */
const keyOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

const minutesOf = (key: string): number => {
  const [hours = 0, minutes = 0] = key.split(":").map(Number)
  return hours * 60 + minutes
}

/**
 * The clock times are named on: `"h23"` reads "21:30", `"h12"` reads "9:30 PM".
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HourCycle = "h23" | "h12"

// Minutes after midnight as a UTC instant, so the formatter never shifts them by the viewer's zone.
const clock = (hourCycle: HourCycle, minute: boolean) => {
  const format = new Intl.DateTimeFormat(undefined, {
    hour: hourCycle === "h23" ? "2-digit" : "numeric",
    ...(minute ? { minute: "2-digit" } : {}),
    hourCycle,
    timeZone: "UTC"
  })
  return (minutes: number) => format.format(minutes * 60_000)
}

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
  /** The clock times are named on. 24-hour by default. */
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
  hourCycle = "h23",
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
  const named = useMemo(() => clock(hourCycle, true), [hourCycle])
  const hours = useMemo(() => {
    const hour = clock(hourCycle, false)
    return Array.from({ length: 24 }, (_, index) => hour(index * 60))
  }, [hourCycle])
  const times = useMemo(() => {
    if (split) return []
    const grid = Array.from({ length: Math.ceil(DAY_MINUTES / interval) }, (_, index) => index * interval)
    return current === null || current % interval === 0 ? grid : [...grid, current].sort((a, b) => a - b)
  }, [current, interval, split])
  const change = useCallback((key: string | null) => {
    if (key !== null) onValueChange(minutesOf(key))
  }, [onValueChange])

  if (split) {
    const hour = Math.floor((current ?? 0) / 60)
    const minute = (current ?? 0) % 60

    return (
      <div role="group" aria-label={label} className={cn("grid grid-cols-2 gap-1.5 tabular-nums", className)}>
        <Select<string>
          presentation="auto"
          disabled={!!disabled}
          value={current === null ? null : String(hour)}
          onValueChange={(next) => {
            if (next !== null) onValueChange(Number(next) * 60 + minute)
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
          value={current === null ? null : String(minute)}
          onValueChange={(next) => {
            if (next !== null) onValueChange(hour * 60 + Number(next))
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
      value={current === null ? null : keyOf(current)}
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
            value={keyOf(minutes)}
            label={named(minutes)}
            disabled={isDisabled?.(minutes) ?? false}
            className="tabular"
          >
            {shading === undefined ? named(minutes) : (
              <span className="flex items-center gap-3">
                {named(minutes)}
                <Shade share={shading(minutes)} />
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
