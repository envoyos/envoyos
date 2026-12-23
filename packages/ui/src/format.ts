/**
 * One formatter for every displayed time, date, duration, size and amount. It follows the browser locale and the
 * device zone unless the settings name them, and a 24-hour clock unless the owner chose 12-hour. It imports
 * neither React nor Effect, so DOM code can call it directly; `@envoyos/ui/format-provider` binds it to React.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Clock style for displayed times: `"h23"` reads "14:05", `"h12"` reads "2:05 PM".
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export type HourCycle = "h23" | "h12"

/**
 * Locale, zone and clock for every displayed value. `undefined` means the browser's own locale or the device's zone.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export interface FormatSettings {
  readonly locale?: string | undefined
  readonly timeZone?: string | undefined
  readonly hourCycle: HourCycle
}

/**
 * The browser locale, the device zone and a 24-hour clock.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const defaultFormatSettings: FormatSettings = { hourCycle: "h23" }

/**
 * A point in time, as Unix milliseconds or a `Date`.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export type Instant = number | Date

/**
 * Display functions for one settings value. Every function returns "—" for a non-finite number or an invalid date.
 * Calendar days and wall-clock fields are read in the settings' zone, not the device's.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export interface Format {
  readonly settings: FormatSettings
  /** "14:05", "2:05 PM"; with `seconds`, "14:05:09". */
  readonly time: (at: Instant, options?: { readonly seconds?: boolean }) => string
  /**
   * Minutes after midnight on the owner's clock: 570 is "09:30" or "9:30 AM", and 1440 wraps to "00:00". With
   * `hourOnly`, "09" or "9 AM".
   */
  readonly clock: (minutes: number, options?: { readonly hourOnly?: boolean }) => string
  /**
   * "Dec 19", "Fri, Dec 19", "Dec 19, 2025" in en-US. The year shows when it is not the current one, or with
   * `year: "always"`. `width: "long"` spells out the month and weekday: "Friday, December 19".
   */
  readonly date: (
    at: Instant,
    options?: {
      readonly weekday?: boolean
      readonly year?: "auto" | "always"
      readonly width?: "short" | "long"
    }
  ) => string
  /** "Dec 19, 14:05"; the year follows the same rule as `date`. */
  readonly dateTime: (
    at: Instant,
    options?: { readonly seconds?: boolean; readonly year?: "auto" | "always" }
  ) => string
  /** "Today at 14:05", "Yesterday at 09:12", "Dec 12 at 09:12", by calendar day in the format's zone. */
  readonly when: (at: Instant, now: Instant) => string
  /** "Dec 19, 14:05 – 15:30", through `Intl.DateTimeFormat.formatRange`. A reversed range is put in order. */
  readonly range: (start: Instant, end: Instant) => string
  /** "3 minutes ago", "in 2 hours", "now", through `Intl.RelativeTimeFormat`. */
  readonly ago: (at: Instant, now: Instant) => string
  /**
   * "350 ms", "1.2 sec", "4 min 3 sec", "2 hr 5 min", "3 days": the two largest units, rounded to the smaller
   * one. `units: 1` keeps only the largest. A negative duration reads as zero.
   */
  readonly duration: (milliseconds: number, options?: { readonly units?: 1 | 2 }) => string
  /** "512 bytes", "1.5 KB", "8 GB": multiples of 1,024 with the locale's kilobyte, megabyte and gigabyte names. */
  readonly bytes: (bytes: number) => string
  /** Ledger microdollars as USD: "$1.20"; `exact` keeps up to 6 fraction digits; a positive amount under a cent is "Under $0.01". */
  readonly money: (microdollars: number, options?: { readonly exact?: boolean }) => string
  /** "1,234.5"; up to 3 fraction digits unless `maximumFractionDigits` says otherwise. */
  readonly number: (value: number, options?: { readonly maximumFractionDigits?: number }) => string
  /** A ratio: 0.423 is "42.3%". */
  readonly percent: (ratio: number) => string
  /** "1.2K". */
  readonly compact: (value: number) => string
  /** The weekday alone: "F", "Fri" (the default) or "Friday". */
  readonly weekday: (at: Instant, width?: "narrow" | "short" | "long") => string
  /** The month alone, "December", or "December 2026" with `year`; `width: "short"` gives "Dec". */
  readonly month: (at: Instant, options?: { readonly width?: "short" | "long"; readonly year?: boolean }) => string
  /** The day of the month alone, in the locale's digits: "19". */
  readonly day: (at: Instant) => string
  /** The calendar day as "2026-12-19", for keys and comparisons. Not localized. */
  readonly dayKey: (at: Instant) => string
  /** Minutes after midnight on the wall clock, for comparing with `clock` values. `NaN` for an invalid instant. */
  readonly minuteOfDay: (at: Instant) => number
}

const placeholder = "—"
const dayMilliseconds = 86_400_000
const microdollarsPerDollar = 1_000_000
const byteUnits = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"] as const

// Duration units from the largest down, with their length in seconds.
const durationUnits = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1]
] as const

// Relative-time steps: the unit applies while the rounded count stays below the limit.
const relativeUnits = [
  ["minute", 60_000, 60],
  ["hour", 3_600_000, 24],
  ["day", dayMilliseconds, 7],
  ["week", 7 * dayMilliseconds, 5],
  ["month", 30.4375 * dayMilliseconds, 12],
  ["year", 365.25 * dayMilliseconds, Infinity]
] as const

// The Date range is ±8.64e15 ms. A finite instant outside it would make Intl throw, so it counts as invalid.
const millisecondsOf = (at: Instant) => {
  const milliseconds = typeof at === "number" ? at : at.getTime()

  return Math.abs(milliseconds) > 8.64e15 ? Number.NaN : milliseconds
}

// A malformed locale or an unknown zone from a setting would throw on the first format, inside render, so it falls
// back to the device's own.
const accepted = (make: () => unknown): boolean => {
  try {
    make()
    return true
  } catch {
    return false
  }
}

const twoDigits = (value: number) => String(value).padStart(2, "0")

const wrapMinutes = (minutes: number) => (Math.floor(minutes) % 1440 + 1440) % 1440

/**
 * Builds the display functions for `settings`. Each `Intl` object is created on first use and reused, so callers
 * hold one `Format` per settings value instead of creating one per call.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function makeFormat(settings: FormatSettings): Format {
  const { hourCycle } = settings
  const locale = settings.locale !== undefined && accepted(() => new Intl.DateTimeFormat(settings.locale)) ?
    settings.locale :
    undefined
  const timeZone = settings.timeZone !== undefined &&
      accepted(() => new Intl.DateTimeFormat("en-US", { timeZone: settings.timeZone })) ?
    settings.timeZone :
    undefined
  // Locales such as en-GB print "0:00" for a numeric hour on a 24-hour clock, and "02:05 PM" for a two-digit one.
  const hour = hourCycle === "h23" ? "2-digit" : "numeric"
  const built = new Map<string, unknown>()
  const once = <A>(key: string, make: () => A): A => {
    if (!built.has(key)) built.set(key, make())

    return built.get(key) as A
  }

  const dates = (key: string, options: Intl.DateTimeFormatOptions) =>
    once("date:" + key, () => new Intl.DateTimeFormat(locale, { timeZone, ...options }))
  const numbers = (key: string, options: Intl.NumberFormatOptions) =>
    once("number:" + key, () => new Intl.NumberFormat(locale, options))
  const relative = (numeric: "always" | "auto") =>
    once("relative:" + numeric, () => new Intl.RelativeTimeFormat(locale, { numeric }))

  // Wall-clock fields in the format's zone. en-US on the Gregorian calendar with Western digits parses as numbers.
  const fields = (milliseconds: number) => {
    const parts = once("fields", () =>
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        calendar: "gregory",
        numberingSystem: "latn",
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric"
      }))
    const values = Object.fromEntries(
      parts.formatToParts(milliseconds).map((part) => [part.type, Number(part.value)])
    )

    return {
      year: values.year!,
      month: values.month!,
      day: values.day!,
      minuteOfDay: values.hour! * 60 + values.minute!
    }
  }
  const dayNumber = (milliseconds: number) => {
    const { year, month, day } = fields(milliseconds)

    return Date.UTC(year, month - 1, day) / dayMilliseconds
  }
  const showYear = (milliseconds: number, year: "auto" | "always" | undefined, now: number) =>
    year === "always" || fields(milliseconds).year !== fields(now).year

  const timeOptions = (seconds: boolean): Intl.DateTimeFormatOptions => ({
    hour,
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
    hourCycle
  })

  const dateText = (
    milliseconds: number,
    options: Parameters<Format["date"]>[1],
    now: number
  ) => {
    const long = options?.width === "long"
    const weekday = options?.weekday === true
    const year = showYear(milliseconds, options?.year, now)

    return dates("day:" + long + weekday + year, {
      day: "numeric",
      month: long ? "long" : "short",
      ...(weekday ? { weekday: long ? "long" : "short" } : {}),
      ...(year ? { year: "numeric" } : {})
    }).format(milliseconds)
  }

  // The locale's words between a date and a time ("at", "um"), and which comes first, read from its long pattern.
  const joint = () =>
    once("joint", () => {
      const options = { hourCycle, timeZone: "UTC" } as const
      const both = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", ...options }).format(0)
      const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(0)
      const time = new Intl.DateTimeFormat(locale, { timeStyle: "short", ...options }).format(0)
      if (both.startsWith(date) && both.includes(time, date.length)) {
        return { timeFirst: false, between: both.slice(date.length, both.indexOf(time, date.length)) }
      }
      if (both.endsWith(date) && both.startsWith(time)) {
        return { timeFirst: true, between: both.slice(time.length, both.length - date.length) }
      }

      return { timeFirst: false, between: ", " }
    })

  const time: Format["time"] = (at, options) => {
    const milliseconds = millisecondsOf(at)
    if (!Number.isFinite(milliseconds)) return placeholder

    const seconds = options?.seconds === true

    return dates("time:" + seconds, timeOptions(seconds)).format(milliseconds)
  }

  const date: Format["date"] = (at, options) => {
    const milliseconds = millisecondsOf(at)

    return Number.isFinite(milliseconds) ? dateText(milliseconds, options, Date.now()) : placeholder
  }

  const when: Format["when"] = (at, now) => {
    const milliseconds = millisecondsOf(at)
    const reference = millisecondsOf(now)
    if (!Number.isFinite(milliseconds) || !Number.isFinite(reference)) return placeholder

    const days = dayNumber(milliseconds) - dayNumber(reference)
    const { timeFirst, between } = joint()
    const clockText = time(milliseconds)
    if (Math.abs(days) > 1) {
      const dayText = dateText(milliseconds, undefined, reference)

      return timeFirst ? clockText + between + dayText : dayText + between + clockText
    }
    const word = relative("auto").format(days, "day")

    return timeFirst
      ? clockText + between + word
      : word.charAt(0).toLocaleUpperCase(locale) + word.slice(1) + between + clockText
  }

  const durationPart = (unit: string, value: number, fractionDigits = 0) =>
    numbers("unit:" + unit + fractionDigits, {
      style: "unit",
      unit,
      unitDisplay: "short",
      maximumFractionDigits: fractionDigits
    }).format(value)

  const duration: Format["duration"] = (milliseconds, options) => {
    if (!Number.isFinite(milliseconds)) return placeholder

    const value = Math.max(0, milliseconds)
    // Sub-10 ms spans keep their fraction so short trace spans don't all read "0 ms".
    if (value < 1_000) return durationPart("millisecond", value, value < 10 ? 2 : 0)
    if (value < 59_950) return durationPart("second", value / 1_000, 1)

    const keep = options?.units ?? 2
    const largestOf = (seconds: number) => durationUnits.findIndex(([, size]) => seconds >= size)
    const total = Math.round(value / 1_000)
    const smallest = Math.min(largestOf(total) + keep - 1, durationUnits.length - 1)
    const step = durationUnits[smallest][1]
    const rounded = Math.round(total / step) * step
    const largest = largestOf(rounded)
    const shown = durationUnits.slice(largest, Math.min(largest + keep, durationUnits.length))
    let rest = rounded
    const parts = shown.flatMap(([unit, size]) => {
      const count = Math.floor(rest / size)
      rest -= count * size

      return count === 0 ? [] : [durationPart(unit, count)]
    })

    return once("units", () => new Intl.ListFormat(locale, { type: "unit", style: "narrow" })).format(parts)
  }

  const bytes: Format["bytes"] = (value) => {
    if (!Number.isFinite(value)) return placeholder

    let scale = 0
    while (scale < byteUnits.length - 1 && Math.abs(value) >= 1024 ** (scale + 1)) scale++
    // 1,023.96 KB rounds to "1,024 KB"; show it as the next unit instead.
    if (scale < byteUnits.length - 1 && Math.round(Math.abs(value) / 1024 ** scale * 10) / 10 >= 1024) scale++
    const unit = byteUnits[scale]

    return numbers("bytes:" + unit, {
      style: "unit",
      unit,
      // "512 byte" is the short form in en; the long form reads "512 bytes". Larger units keep the short "GB".
      unitDisplay: scale === 0 ? "long" : "short",
      maximumFractionDigits: scale === 0 ? 0 : 1
    })
      .formatToParts(value / 1024 ** scale)
      // CLDR spells the kilobyte "kB"; the owner reads sizes as KB, MB and GB.
      .map((part) => part.type === "unit" && part.value === "kB" ? "KB" : part.value)
      .join("")
  }

  const money: Format["money"] = (microdollars, options) => {
    if (!Number.isFinite(microdollars)) return placeholder

    const exact = options?.exact === true
    const dollars = numbers("money:" + exact, {
      style: "currency",
      currency: "USD",
      ...(exact ? { minimumFractionDigits: 2, maximumFractionDigits: 6 } : {})
    })
    if (!exact && microdollars !== 0 && Math.abs(microdollars) < microdollarsPerDollar / 100) {
      return "Under " + dollars.format(Math.sign(microdollars) * 0.01)
    }

    return dollars.format(microdollars / microdollarsPerDollar)
  }

  const number: Format["number"] = (value, options) => {
    if (!Number.isFinite(value)) return placeholder

    const digits = options?.maximumFractionDigits

    return numbers("plain:" + digits, digits === undefined ? {} : { maximumFractionDigits: digits }).format(value)
  }

  return {
    settings,
    time,
    clock: (minutes, options) => {
      if (!Number.isFinite(minutes)) return placeholder

      const hourOnly = options?.hourOnly === true

      return once("clock:" + hourOnly, () =>
        new Intl.DateTimeFormat(locale, {
          hour,
          ...(hourOnly ? {} : { minute: "2-digit" }),
          hourCycle,
          // Minutes after midnight read as a UTC instant, so no zone shifts them.
          timeZone: "UTC"
        })).format(wrapMinutes(minutes) * 60_000)
    },
    date,
    dateTime: (at, options) => {
      const milliseconds = millisecondsOf(at)
      if (!Number.isFinite(milliseconds)) return placeholder

      const seconds = options?.seconds === true
      const year = showYear(milliseconds, options?.year, Date.now())

      return dates("dateTime:" + seconds + year, {
        day: "numeric",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
        ...timeOptions(seconds)
      }).format(milliseconds)
    },
    when,
    range: (start, end) => {
      const from = millisecondsOf(start)
      const to = millisecondsOf(end)
      if (!Number.isFinite(from) || !Number.isFinite(to)) return placeholder

      const now = Date.now()
      const year = showYear(from, undefined, now) || showYear(to, undefined, now)

      return dates("range:" + year, {
        day: "numeric",
        month: "short",
        ...(year ? { year: "numeric" } : {}),
        ...timeOptions(false)
      }).formatRange(Math.min(from, to), Math.max(from, to))
    },
    ago: (at, now) => {
      const difference = millisecondsOf(at) - millisecondsOf(now)
      if (!Number.isFinite(difference)) return placeholder
      if (Math.abs(difference) < 60_000) return relative("auto").format(0, "second")

      for (const [unit, size, limit] of relativeUnits) {
        const count = Math.round(Math.abs(difference) / size)
        if (count < limit) return relative("always").format(Math.sign(difference) * count, unit)
      }

      return placeholder
    },
    duration,
    bytes,
    money,
    number,
    percent: (ratio) =>
      Number.isFinite(ratio)
        ? numbers("percent", { style: "percent", maximumFractionDigits: 1 }).format(ratio)
        : placeholder,
    compact: (value) =>
      Number.isFinite(value)
        ? numbers("compact", { notation: "compact", maximumFractionDigits: 1 }).format(value)
        : placeholder,
    weekday: (at, width = "short") => {
      const milliseconds = millisecondsOf(at)

      return Number.isFinite(milliseconds)
        ? dates("weekday:" + width, { weekday: width }).format(milliseconds)
        : placeholder
    },
    month: (at, options) => {
      const milliseconds = millisecondsOf(at)
      if (!Number.isFinite(milliseconds)) return placeholder

      const width = options?.width ?? "long"
      const year = options?.year === true

      return dates("month:" + width + year, { month: width, ...(year ? { year: "numeric" } : {}) }).format(milliseconds)
    },
    day: (at) => {
      const milliseconds = millisecondsOf(at)

      return Number.isFinite(milliseconds) ? dates("dayOfMonth", { day: "numeric" }).format(milliseconds) : placeholder
    },
    dayKey: (at) => {
      const milliseconds = millisecondsOf(at)
      if (!Number.isFinite(milliseconds)) return placeholder

      const { year, month, day } = fields(milliseconds)

      return year + "-" + twoDigits(month) + "-" + twoDigits(day)
    },
    minuteOfDay: (at) => {
      const milliseconds = millisecondsOf(at)

      return Number.isFinite(milliseconds) ? fields(milliseconds).minuteOfDay : Number.NaN
    }
  }
}

/**
 * Minutes after midnight as "HH:mm", for `<input type="time">` values and stored schedule slots. Not localized:
 * 570 is "09:30" and 1440 wraps to "00:00". A non-finite value gives "", an empty input.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const clockValue = (minutes: number): string => {
  if (!Number.isFinite(minutes)) return ""

  const wrapped = wrapMinutes(minutes)

  return twoDigits(Math.floor(wrapped / 60)) + ":" + twoDigits(wrapped % 60)
}

/**
 * Reads an "HH:mm" or "HH:mm:ss" value, as `<input type="time">` gives it, as minutes after midnight. Seconds are
 * dropped. Anything else is `undefined`.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const parseClockValue = (value: string): number | undefined => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(value)

  return match === null ? undefined : Number(match[1]) * 60 + Number(match[2])
}
