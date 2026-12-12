import { assert, describe, it } from "@effect/vitest"
import { checkSpend, type ModelJob, type SpendCheck } from "@envoyos/tide-domain/models/Jobs"

const OK: SpendCheck = { _tag: "Ok" }
const SPARE = { spent: 0, cap: 1000 }

describe("checkSpend", () => {
  it.each<[string, ModelJob, number, number, SpendCheck]>([
    ["runs a deferrable job under 60% of the day", "tagger", 59, 0, OK],
    ["defers a deferrable job at 60% of the day", "tagger", 60, 0, { _tag: "Deferred", until: "tomorrow" }],
    ["defers a deferrable job at 80% of the month", "tagger", 0, 800, { _tag: "Deferred", until: "nextMonth" }],
    ["runs a deferrable job under 80% of the month", "tagger", 0, 799, OK],
    ["runs a proactive job at 84% of the day", "feedbackReasons", 84, 0, OK],
    ["defers a proactive job at 85% of the day", "feedbackReasons", 85, 0, { _tag: "Deferred", until: "tomorrow" }],
    ["defers a proactive job at 90% of the month", "feedbackReasons", 0, 900, {
      _tag: "Deferred",
      until: "nextMonth"
    }],
    ["runs an owner-facing job at 99% of the day", "ask", 99, 0, OK],
    ["stops an owner-facing job at 100% of the day", "ask", 100, 0, { _tag: "Stopped", until: "tomorrow" }],
    ["stops an owner-facing job at 100% of the month", "ask", 0, 1000, { _tag: "Stopped", until: "nextMonth" }],
    ["says the month when both are spent", "ask", 100, 1000, { _tag: "Stopped", until: "nextMonth" }]
  ])("%s", (_name, job, day, month, expected) => {
    assert.deepStrictEqual(
      checkSpend({ job, on: true, day: { spent: day, cap: 100 }, month: { spent: month, cap: 1000 } }),
      expected
    )
  })

  it("is Off when the job's switch is off", () => {
    assert.deepStrictEqual(checkSpend({ job: "ask", on: false, day: SPARE, month: SPARE }), { _tag: "Off" })
  })

  it("is Off before a spent cap is read", () => {
    assert.deepStrictEqual(
      checkSpend({ job: "ask", on: false, day: { spent: 2000, cap: 1000 }, month: SPARE }),
      { _tag: "Off" }
    )
  })
})
