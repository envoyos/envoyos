/**
 * Select local time in minutes after midnight.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback, useMemo } from "react"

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
 * Format minutes after midnight on a 12-hour clock.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const twelveHour = (minutes: number): string => {
  const hours = Math.floor(minutes / 60)
  const shown = hours % 12 === 0 ? 12 : hours % 12
  return `${shown}:${String(minutes % 60).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`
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
  readonly placeholder?: string
  readonly size?: SelectTriggerProps["size"]
  readonly disabled?: boolean
  readonly "aria-label"?: string
  readonly className?: string
}

// A bar as long as `share` of its track: the same mark as the schedule dialog's best times.
function Shade({ share }: { readonly share: number }) {
  const fill = useMemo(() => ({ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }), [share])
  return (
    <span aria-hidden="true" className="relative ms-auto h-1.5 w-8 shrink-0 overflow-hidden rounded-full bg-field-2">
      <span className={cn("absolute inset-y-0 start-0 rounded-full bg-accent", share <= 0 && "hidden")} style={fill} />
    </span>
  )
}

const hours = Array.from({ length: 24 }, (_, hour) => twelveHour(hour * 60).replace(":00", ""))
const minutes = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, "0"))

/**
 * A time of day from a list, on a 12-hour clock ("9:30 PM"), every `step` minutes (15 by default). Times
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
  placeholder = "Time",
  size,
  disabled,
  "aria-label": label = "Time",
  className
}: TimePickerProps) {
  const interval = step !== undefined && Number.isSafeInteger(step) && step > 0 ? step : 15
  // Keep 1,440 options out of the menu unless each time needs its own availability.
  const split = interval === 1 && !isDisabled && !shading
  const times = useMemo(
    () => split ? [] : Array.from({ length: Math.ceil(DAY_MINUTES / interval) }, (_, index) => index * interval),
    [interval, split]
  )
  const change = useCallback((key: string | null) => {
    if (key !== null) onValueChange(minutesOf(key))
  }, [onValueChange])

  if (split) {
    const hour = Math.floor((value ?? 0) / 60)
    const minute = (value ?? 0) % 60

    return (
      <div role="group" aria-label={label} className={cn("grid grid-cols-2 gap-1.5 tabular-nums", className)}>
        <Select<string>
          presentation="auto"
          disabled={!!disabled}
          value={value === null ? null : String(hour)}
          onValueChange={(next) => {
            if (next !== null) onValueChange(Number(next) * 60 + minute)
          }}
        >
          <SelectTrigger aria-label={label + " hour"} placeholder={placeholder} size={size ?? "md"} />
          <SelectContent>
            {hours.map((text, index) => <SelectItem key={text} value={String(index)} label={text}>{text}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select<string>
          presentation="auto"
          disabled={!!disabled}
          value={value === null ? null : String(minute)}
          onValueChange={(next) => {
            if (next !== null) onValueChange(hour * 60 + Number(next))
          }}
        >
          <SelectTrigger aria-label={label + " minute"} placeholder="Minutes" size={size ?? "md"} />
          <SelectContent>
            {minutes.map((text, index) => (
              <SelectItem key={text} value={String(index)} label={text + " min"}>{text}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }

  return (
    <Select<string>
      value={value === null ? null : keyOf(value)}
      onValueChange={change}
      presentation="auto"
      {...(disabled === undefined ? {} : { disabled })}
    >
      <SelectTrigger
        aria-label={label}
        placeholder={placeholder}
        {...(size === undefined ? {} : { size })}
        {...(className === undefined ? {} : { className })}
      />
      <SelectContent>
        {times.map((minutes) => (
          <SelectItem
            key={minutes}
            value={keyOf(minutes)}
            label={twelveHour(minutes)}
            disabled={isDisabled?.(minutes) ?? false}
            className="tabular"
          >
            {shading === undefined ? twelveHour(minutes) : (
              <span className="flex items-center gap-3">
                {twelveHour(minutes)}
                <Shade share={shading(minutes)} />
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
