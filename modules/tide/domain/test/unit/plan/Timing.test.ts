import { assert, describe, it } from "@effect/vitest"
import { nextSlots, scheduleWarnings } from "@envoyos/tide-domain/plan/Timing"

const UTC = { timeZone: "UTC", quietHours: null }
const MON_9 = Date.UTC(2026, 11, 7, 9)
const HOUR = 3_600_000

describe("scheduleWarnings", () => {
  it("an original with nothing else that day: none", () => {
    assert.deepStrictEqual(scheduleWarnings(MON_9, [], UTC, true), [])
  })

  it("an original an hour after another: too close", () => {
    const warnings = scheduleWarnings(MON_9 + HOUR, [MON_9], UTC, true)

    assert.deepStrictEqual(warnings.map((warning) => [warning.rule, warning.message.startsWith("60 minutes")]), [[
      "tooClose",
      true
    ]])
  })

  it("an original ninety minutes after another: fine", () => {
    assert.deepStrictEqual(scheduleWarnings(MON_9 + 1.5 * HOUR, [MON_9], UTC, true), [])
  })

  it("a fourth original in a day: the day is full", () => {
    const warnings = scheduleWarnings(MON_9 + 9 * HOUR, [MON_9, MON_9 + 3 * HOUR, MON_9 + 6 * HOUR], UTC, true)

    assert.deepStrictEqual(warnings.map((warning) => warning.rule), ["dayFull"])
  })

  it("a reply right after an original: neither counted nor spaced", () => {
    assert.deepStrictEqual(scheduleWarnings(MON_9 + 10 * 60_000, [MON_9], UTC, false), [])
  })

  it("in quiet hours: info", () => {
    const clock = { timeZone: "UTC", quietHours: { from: "22:00", to: "07:00" } }

    const warnings = scheduleWarnings(Date.UTC(2026, 11, 7, 23), [], clock, false)

    assert.deepStrictEqual(warnings.map((warning) => [warning.rule, warning.severity]), [["quietHours", "info"]])
  })

  it("days counted in the user's time zone: 23:00 and 01:00 next day in Kolkata are two days", () => {
    const kolkata = { timeZone: "Asia/Kolkata", quietHours: null }
    // 23:00 and 23:30 UTC are 04:30 and 05:00 the same day in Kolkata.
    const others = [Date.UTC(2026, 11, 7, 1), Date.UTC(2026, 11, 7, 4), Date.UTC(2026, 11, 7, 7)]

    assert.deepStrictEqual(scheduleWarnings(Date.UTC(2026, 11, 7, 20), others, kolkata, true), [])
  })
})

describe("nextSlots", () => {
  it("the busiest hours first, returned in time order", () => {
    const heatmap = [{ weekday: 1, hour: 18, activity: 90 }, { weekday: 2, hour: 9, activity: 50 }]

    const slots = nextSlots({ now: MON_9, days: 2, count: 2, heatmap, others: [], original: true, clock: UTC })

    assert.deepStrictEqual(slots, [
      { at: Date.UTC(2026, 11, 7, 18), activity: 90 },
      { at: Date.UTC(2026, 11, 8, 9), activity: 50 }
    ])
  })

  it("no activity known: the earliest hours allowed, spaced", () => {
    const slots = nextSlots({ now: MON_9, days: 1, count: 2, heatmap: [], others: [], original: true, clock: UTC })

    assert.deepStrictEqual(slots.map((slot) => slot.at), [MON_9 + HOUR, MON_9 + 3 * HOUR])
  })

  it("a busy hour too close to a post: skipped", () => {
    const heatmap = [{ weekday: 1, hour: 10, activity: 90 }, { weekday: 1, hour: 14, activity: 10 }]

    const slots = nextSlots({
      now: MON_9,
      days: 1,
      count: 1,
      heatmap,
      others: [MON_9 + 0.5 * HOUR],
      original: true,
      clock: UTC
    })

    assert.deepStrictEqual(slots, [{ at: Date.UTC(2026, 11, 7, 14), activity: 10 }])
  })

  it("quiet hours: never offered", () => {
    const clock = { timeZone: "UTC", quietHours: { from: "10:00", to: "12:00" } }
    const heatmap = [{ weekday: 1, hour: 10, activity: 90 }, { weekday: 1, hour: 13, activity: 10 }]

    const slots = nextSlots({ now: MON_9, days: 1, count: 1, heatmap, others: [], original: false, clock })

    assert.deepStrictEqual(slots, [{ at: Date.UTC(2026, 11, 7, 13), activity: 10 }])
  })
})
