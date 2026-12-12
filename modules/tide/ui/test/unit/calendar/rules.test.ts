import { assert, describe, it } from "@effect/vitest"

import {
  fullDays,
  isQuietAt,
  quietSpans,
  resistQuiet,
  type RulePost,
  spacingOf
} from "../../../src/tide/calendar/rules.ts"

const LIMITS = { originalsPerDay: 3, minutesBetween: 90 }
const HOUR = 3_600_000
const NINE = Date.UTC(2026, 11, 10, 9)

const post = (id: string, at: number, extra: Partial<RulePost> = {}): RulePost => ({
  id,
  accountId: "a",
  at,
  day: "2026-12-10",
  original: true,
  state: "scheduled",
  ...extra
})

describe("spacingOf", () => {
  const placed = { id: "moving", accountId: "a", at: NINE, day: "2026-12-10", original: true }

  it("an original alone on its day: nothing too close, one original", () => {
    assert.deepStrictEqual(spacingOf([], placed, LIMITS), { tooClose: [], originals: 1, dayFull: false })
  })

  it.each([
    ["89 minutes away is too close", 89 * 60_000, ["b"]],
    ["90 minutes away is far enough", 90 * 60_000, []],
    ["89 minutes before is too close", -89 * 60_000, ["b"]]
  ])("%s", (_, offset, expected) => {
    assert.deepStrictEqual(spacingOf([post("b", NINE + offset)], placed, LIMITS).tooClose, expected)
  })

  it.each([
    ["another account's post", { accountId: "other" }],
    ["a reply", { original: false }],
    ["a proposed time", { state: "proposed" as const }],
    ["the moved post itself", { id: "moving" }]
  ])("%s never counts", (_, extra) => {
    assert.deepStrictEqual(spacingOf([post("b", NINE + 60_000, extra)], placed, LIMITS), {
      tooClose: [],
      originals: 1,
      dayFull: false
    })
  })

  it("a posted original counts", () => {
    assert.deepStrictEqual(spacingOf([post("b", NINE + 60_000, { state: "posted" })], placed, LIMITS).tooClose, [
      "b"
    ])
  })

  it("a third original fills the day without passing it", () => {
    const posts = [post("b", NINE + 3 * HOUR), post("c", NINE + 6 * HOUR)]
    assert.deepStrictEqual(spacingOf(posts, placed, LIMITS), { tooClose: [], originals: 3, dayFull: false })
  })

  it("a fourth original passes the limit", () => {
    const posts = [post("b", NINE + 3 * HOUR), post("c", NINE + 6 * HOUR), post("d", NINE + 9 * HOUR)]
    assert.deepStrictEqual(spacingOf(posts, placed, LIMITS), { tooClose: [], originals: 4, dayFull: true })
  })

  it("originals on another day are not counted for this one", () => {
    const posts = [post("b", NINE + 24 * HOUR, { day: "2026-12-11" })]
    assert.deepStrictEqual(spacingOf(posts, placed, LIMITS).originals, 1)
  })

  it("a reply breaks no limit", () => {
    const posts = [post("b", NINE + 60_000)]
    assert.deepStrictEqual(spacingOf(posts, { ...placed, original: false }, LIMITS), {
      tooClose: [],
      originals: 0,
      dayFull: false
    })
  })
})

describe("fullDays", () => {
  it("a day with four originals of one account", () => {
    const posts = ["b", "c", "d", "e"].map((id, index) => post(id, NINE + index * 2 * HOUR))
    assert.deepStrictEqual([...fullDays(posts, LIMITS)], ["2026-12-10"])
  })

  it("four originals across two accounts fill nothing", () => {
    const posts = ["b", "c", "d", "e"].map((id, index) =>
      post(id, NINE + index * 2 * HOUR, { accountId: index % 2 === 0 ? "a" : "z" })
    )
    assert.deepStrictEqual([...fullDays(posts, LIMITS)], [])
  })

  it("proposed times and replies are not counted", () => {
    const posts = [
      post("b", NINE),
      post("c", NINE + HOUR),
      post("d", NINE + 2 * HOUR, { state: "proposed" }),
      post("e", NINE + 3 * HOUR, { original: false })
    ]
    assert.deepStrictEqual([...fullDays(posts, LIMITS)], [])
  })
})

describe("quietSpans", () => {
  it.each([
    ["none", null, []],
    ["within the day", { from: "13:00", to: "14:30" }, [{ from: 780, to: 870 }]],
    ["overnight, clipped to 06:00 to 24:00", { from: "22:00", to: "08:00" }, [
      { from: 360, to: 480 },
      { from: 1320, to: 1440 }
    ]],
    ["overnight, ending before the grid starts", { from: "23:00", to: "05:00" }, [{ from: 1380, to: 1440 }]]
  ])("%s", (_, quiet, expected) => {
    assert.deepStrictEqual(quietSpans(quiet, 6, 24), expected)
  })
})

describe("isQuietAt", () => {
  const quiet = { from: "22:00", to: "08:00" }
  it.each([
    ["the start is quiet", 22 * 60, true],
    ["past midnight is quiet", 60, true],
    ["the end is not", 8 * 60, false],
    ["midday is not", 12 * 60, false]
  ])("%s", (_, minutes, expected) => {
    assert.strictEqual(isQuietAt(quiet, minutes), expected)
  })
})

describe("resistQuiet", () => {
  const GRID = { from: 360, to: 1440 }
  const EVENING = [{ from: 1320, to: 1440 }]
  const MORNING = [{ from: 360, to: 480 }]
  const MIDDAY = [{ from: 780, to: 900 }]
  const DETENT = { minutes: 30, give: 0.5 }

  it.each([
    ["outside the quiet hours: where the pointer is", EVENING, 1300, 1300],
    ["10 minutes in from 22:00: held to 5", EVENING, 1330, 1325],
    ["the end of the detent: held to 15", EVENING, 1350, 1335],
    ["past the detent: 1:1 again, 15 behind", EVENING, 1400, 1385],
    ["the morning span entered from 08:00, upwards", MORNING, 470, 475],
    ["the grid's start is no way in: 06:01 is held from 08:00, 15 behind", MORNING, 361, 376],
    ["a midday span from its nearer edge, 15:00", MIDDAY, 890, 895]
  ])("%s", (_, spans, minutes, expected) => {
    assert.strictEqual(resistQuiet(minutes, spans, GRID, DETENT), expected)
  })
})
