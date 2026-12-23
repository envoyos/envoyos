import { afterAll, assert, beforeAll, describe, it, vi } from "@effect/vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { FormatProvider, useFormat } from "../src/format-provider.tsx"
import { clockValue, type FormatSettings, makeFormat, parseClockValue } from "../src/format.ts"

// Every case names its locale and zone, so the results hold under any TZ the process runs with.
const lisbon = { locale: "en-US", timeZone: "Europe/Lisbon" } as const
const format = makeFormat({ ...lisbon, hourCycle: "h23" })
const twelve = makeFormat({ ...lisbon, hourCycle: "h12" })
const at = Date.UTC(2026, 11, 19, 14, 5, 9)

const table = <A>(rows: ReadonlyArray<readonly [A, string]>, run: (input: A) => string) =>
  assert.deepStrictEqual(rows.map(([input]) => [input, run(input)]), rows.map((row) => [...row]))

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 22, 12) })
})

afterAll(() => {
  vi.useRealTimers()
})

describe("invalid input", () => {
  it("shows a placeholder for an instant outside the Date range", () => {
    assert.deepStrictEqual([format.time(1e20), format.dayKey(1e20)], ["—", "—"])
  })

  it("falls back to the device locale and zone for bad settings", () => {
    const fallback = makeFormat({ locale: "en_US", timeZone: "Mars/Olympus", hourCycle: "h23" })

    assert.strictEqual(fallback.time(at), makeFormat({ hourCycle: "h23" }).time(at))
  })
})

describe("time and clock", () => {
  it("follows the hour cycle, not the locale's default clock", () => {
    assert.deepStrictEqual(
      [format.time(at), twelve.time(at), format.time(at, { seconds: true }), format.time(new Date(at))],
      ["14:05", "2:05 PM", "14:05:09", "14:05"]
    )
  })

  it("reads minutes after midnight without shifting them by a zone", () => {
    table([[570, "09:30"], [0, "00:00"], [1440, "00:00"], [-30, "23:30"]], (minutes) => format.clock(minutes))
    assert.deepStrictEqual(
      [twelve.clock(570), format.clock(570, { hourOnly: true }), twelve.clock(1290, { hourOnly: true })],
      ["9:30 AM", "09", "9 PM"]
    )
  })

  it("keeps two-digit hours on a 24-hour clock in every locale", () => {
    assert.strictEqual(makeFormat({ locale: "en-GB", timeZone: "UTC", hourCycle: "h23" }).clock(5), "00:05")
  })
})

describe("dates", () => {
  it("shows the year only outside the current one, or when asked", () => {
    assert.deepStrictEqual(
      [
        format.date(at),
        format.date(at, { weekday: true }),
        format.date(at, { year: "always" }),
        format.date(Date.UTC(2025, 11, 19, 12)),
        format.date(at, { weekday: true, width: "long" }),
        format.dateTime(at),
        format.dateTime(at, { seconds: true, year: "always" })
      ],
      [
        "Dec 19",
        "Sat, Dec 19",
        "Dec 19, 2026",
        "Dec 19, 2025",
        "Saturday, December 19",
        "Dec 19, 14:05",
        "Dec 19, 2026, 14:05:09"
      ]
    )
  })

  it("names single calendar fields", () => {
    assert.deepStrictEqual(
      [
        format.weekday(at, "narrow"),
        format.weekday(at),
        format.weekday(at, "long"),
        format.month(at),
        format.month(at, { width: "short" }),
        format.month(at, { year: true }),
        format.day(at)
      ],
      ["S", "Sat", "Saturday", "December", "Dec", "December 2026", "19"]
    )
  })

  it("reads calendar days and wall-clock minutes in the format's zone", () => {
    const late = Date.UTC(2026, 11, 19, 23, 30)
    const paris = makeFormat({ locale: "en-US", timeZone: "Europe/Paris", hourCycle: "h23" })

    assert.deepStrictEqual(
      [format.dayKey(late), paris.dayKey(late), format.minuteOfDay(late), paris.minuteOfDay(late)],
      ["2026-12-19", "2026-12-20", 1410, 30]
    )
  })

  it("names the day by the calendar in the format's zone", () => {
    const late = Date.UTC(2026, 11, 18, 23, 30)
    const now = Date.UTC(2026, 11, 19, 0, 10)
    const paris = makeFormat({ locale: "en-US", timeZone: "Europe/Paris", hourCycle: "h23" })

    assert.deepStrictEqual(
      [
        format.when(late, now),
        paris.when(late, now),
        format.when(Date.UTC(2026, 11, 20, 9, 12), now),
        format.when(Date.UTC(2026, 11, 12, 9, 12), now),
        format.when(Date.UTC(2025, 11, 12, 9, 12), now),
        twelve.when(late, now)
      ],
      [
        "Yesterday at 23:30",
        "Today at 00:30",
        "Tomorrow at 09:12",
        "Dec 12 at 09:12",
        "Dec 12, 2025 at 09:12",
        "Yesterday at 11:30 PM"
      ]
    )
  })

  it("puts the locale's own words between the day and the time", () => {
    const german = makeFormat({ locale: "de", timeZone: "UTC", hourCycle: "h23" })
    assert.strictEqual(german.when(Date.UTC(2026, 11, 19, 8), Date.UTC(2026, 11, 19, 9)), "Heute um 08:00")
  })

  it("formats a range in order", () => {
    const end = Date.UTC(2026, 11, 19, 15, 30)
    assert.deepStrictEqual(
      [format.range(at, end), format.range(end, at)],
      ["Dec 19, 14:05\u2009–\u200915:30", "Dec 19, 14:05\u2009–\u200915:30"]
    )
  })

  it("says how long ago or how far ahead in the largest whole unit", () => {
    const now = Date.UTC(2026, 11, 19, 12)
    table(
      [
        [now - 20_000, "now"],
        [now - 180_000, "3 minutes ago"],
        [now + 7_200_000, "in 2 hours"],
        [now - 3 * 86_400_000, "3 days ago"],
        [now - 14 * 86_400_000, "2 weeks ago"],
        [now - 400 * 86_400_000, "1 year ago"]
      ],
      (value) => format.ago(value, now)
    )
  })
})

describe("numbers", () => {
  it("shows durations in their two largest units", () => {
    table(
      [
        [350, "350 ms"],
        [0.42, "0.42 ms"],
        [1_200, "1.2 sec"],
        [50_000, "50 sec"],
        [59_990, "1 min"],
        [243_000, "4 min 3 sec"],
        [3_600_000, "1 hr"],
        [7_530_000, "2 hr 6 min"],
        [259_200_000, "3 days"],
        [-5, "0 ms"]
      ],
      (milliseconds) => format.duration(milliseconds)
    )
    assert.strictEqual(format.duration(243_000, { units: 1 }), "4 min")
  })

  it("counts bytes in multiples of 1,024 with KB, MB and GB names", () => {
    table(
      [
        [512, "512 bytes"],
        [1, "1 byte"],
        [1_536, "1.5 KB"],
        [1_048_550, "1 MB"],
        [8 * 1024 ** 3, "8 GB"]
      ],
      (bytes) => format.bytes(bytes)
    )
  })

  it("shows ledger microdollars as USD", () => {
    assert.deepStrictEqual(
      [
        format.money(1_200_000),
        format.money(5_000),
        format.money(0),
        format.money(1_234_567, { exact: true }),
        format.money(1_200_000, { exact: true }),
        format.money(-1)
      ],
      ["$1.20", "Under $0.01", "$0.00", "$1.234567", "$1.20", "Under -$0.01"]
    )
  })

  it("formats plain numbers, ratios and compact counts", () => {
    assert.deepStrictEqual(
      [
        format.number(1234.5678),
        format.number(1234.5678, { maximumFractionDigits: 0 }),
        format.percent(0.423),
        format.compact(1_234)
      ],
      ["1,234.568", "1,235", "42.3%", "1.2K"]
    )
  })

  it("shows a placeholder for missing values", () => {
    assert.deepStrictEqual(
      [
        format.time(Number.NaN),
        format.date(new Date(Number.NaN)),
        format.when(at, Number.NaN),
        format.duration(Number.POSITIVE_INFINITY),
        format.bytes(Number.NaN),
        format.money(Number.NaN),
        format.percent(Number.NaN)
      ],
      ["—", "—", "—", "—", "—", "—", "—"]
    )
  })
})

describe("clock values", () => {
  it("writes and reads the unlocalized HH:mm of time inputs", () => {
    assert.deepStrictEqual([clockValue(570), clockValue(1440), clockValue(Number.NaN)], ["09:30", "00:00", ""])
    table(
      [["09:30", "570"], ["23:59:30", "1439"], ["9:30", "undefined"], ["24:00", "undefined"]],
      (value) => String(parseClockValue(value))
    )
  })
})

describe("FormatProvider", () => {
  const Clock = () => useFormat().clock(570)
  const render = (settings?: FormatSettings) =>
    renderToStaticMarkup(
      settings === undefined
        ? createElement(Clock)
        : createElement(FormatProvider, { settings, children: createElement(Clock) })
    )

  it("gives a 24-hour clock without a provider and the provider's clock inside one", () => {
    assert.deepStrictEqual(
      [render(), render({ locale: "en-US", hourCycle: "h12" })],
      [makeFormat({ hourCycle: "h23" }).clock(570), "9:30 AM"]
    )
  })
})
