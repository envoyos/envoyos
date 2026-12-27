/**
 * A schedule's recurrence in words.
 * @stability unstable
 * @since 0.0.1
 */
import type { Format } from "@envoyos/ui/format"
import { Option, Schema } from "effect"

import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { display } from "../../../lib/displayValue.ts"
import { isTimeZone } from "../../../lib/timeZones.ts"

const weekdays = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"]

const whole = /^\d{1,2}$/
const step = /^\*\/(\d{1,2})$/

const Rule = Schema.Struct({
  kind: Schema.optional(Schema.String),
  expression: Schema.optional(Schema.String),
  timezone: Schema.optional(Schema.NullOr(Schema.String)),
  everyMs: Schema.optional(Schema.Number)
})

const readRule = Schema.decodeUnknownOption(Rule)

const every = (count: string, unit: string) => Number(count) === 1 ? "Every " + unit : `Every ${count} ${unit}s`

// "Weekdays", "Mondays" or "Mondays and Thursdays". A range other than Monday to Friday has no common name.
function dayNames(field: string) {
  if (field === "1-5") return "Weekdays"
  if (field === "0,6" || field === "6,0" || field === "6-7") return "Weekends"

  const days = field.split(",")
  if (!days.every((day) => /^[0-7]$/.test(day))) return undefined

  const names = days.map((day) => weekdays[Number(day) % 7]!)

  return names.length < 2 ? names[0] : names.slice(0, -1).join(", ") + " and " + names.at(-1)
}

/**
 * A five-field cron expression in words, or `undefined` for a pattern with no short name.
 *
 * ```ts
 * import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
 * import { cronWords } from "./features/execution/model/recurrence.ts"
 *
 * cronWords("0 2 * * *", makeFormat(defaultFormatSettings)) // "Every day at 02:00"
 * ```
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function cronWords(expression: string, format: Pick<Format, "clock">) {
  const [minute = "", hour = "", day, month, weekday = ""] = expression.trim().split(/\s+/)
  if (month !== "*") return undefined

  const everyDay = day === "*" && weekday === "*"
  const minutes = step.exec(minute)?.[1]
  if (minutes && hour === "*" && everyDay) return every(minutes, "minute")

  if (minute === "*" && hour === "*" && everyDay) return "Every minute"
  if (!whole.test(minute)) return undefined

  const hours = step.exec(hour)?.[1]
  if (everyDay && (hour === "*" || hours)) {
    const words = every(hours ?? "1", "hour")
    return Number(minute) === 0 ? words : words + " at " + minute.padStart(2, "0") + " past"
  }
  if (!whole.test(hour)) return undefined

  const at = " at " + format.clock(Number(hour) * 60 + Number(minute))
  if (everyDay) return "Every day" + at
  if (day === "*") {
    const names = dayNames(weekday)
    return names && names + at
  }

  return day && whole.test(day) && weekday === "*" ? "Every month on day " + day + at : undefined
}

/**
 * The time zone a schedule names, or `undefined` for an interval, which has none.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function recurrenceZone(row: DisplayRecord) {
  const rule = Option.getOrUndefined(readRule(row.rule))
  if (!rule?.expression) return undefined

  return rule.timezone ?? (typeof row.timezone === "string" ? row.timezone : undefined)
}

// One zone can have two names (Asia/Calcutta, Asia/Kolkata), so both sides go through the browser's own name.
function zoneName(timeZone: string | undefined) {
  const known = timeZone && isTimeZone(timeZone) ? timeZone : undefined

  return new Intl.DateTimeFormat("en", { timeZone: known }).resolvedOptions().timeZone
}

/**
 * How often a schedule runs: "Every day at 02:00", "Every 5 min" or "Once". The time zone follows when it differs from
 * the zone the owner reads times in. An unusual cron pattern shows as written. Empty when the row has no recurrence.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function recurrence(row: DisplayRecord, format: Format) {
  const rule = Option.getOrUndefined(readRule(row.rule))
  if (!rule) return ""
  if (rule.everyMs) return "Every " + display("everyMs", rule.everyMs, format)
  if (!rule.expression) return "Once"

  const zone = recurrenceZone(row)
  const own = zoneName(format.settings.timeZone)
  const words = cronWords(rule.expression, format) ?? rule.expression

  return zone && zoneName(zone) !== own ? words + ", " + zone.split("/").at(-1)!.replaceAll("_", " ") + " time" : words
}
