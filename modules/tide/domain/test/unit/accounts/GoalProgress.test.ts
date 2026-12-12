import { assert, describe, it } from "@effect/vitest"
import { progressOf } from "@envoyos/tide-domain/accounts/GoalProgress"

const DAY = 86_400_000
const GOAL = { startValue: 1000, followers: 2000, since: 0, by: 100 * DAY }

describe("progressOf", () => {
  it("halfway at the halfway day: on track, 10 a day still needed", () => {
    assert.deepStrictEqual(progressOf(GOAL, 1500, 50 * DAY), { done: 0.5, neededPerDay: 10, onTrack: true })
  })

  it("a quarter of the way at the halfway day: behind", () => {
    assert.deepStrictEqual(progressOf(GOAL, 1250, 50 * DAY), { done: 0.25, neededPerDay: 15, onTrack: false })
  })

  it("past the target: done, nothing needed", () => {
    assert.deepStrictEqual(progressOf(GOAL, 2100, 50 * DAY), { done: 1, neededPerDay: 0, onTrack: true })
  })

  it("followers fallen below the start: nothing done", () => {
    assert.deepStrictEqual(progressOf(GOAL, 900, 10 * DAY).done, 0)
  })

  it("the date passed short of the target: no pace can make it", () => {
    assert.deepStrictEqual(progressOf(GOAL, 1500, 101 * DAY), { done: 0.5, neededPerDay: null, onTrack: false })
  })

  it("followers unknown: nothing known", () => {
    assert.deepStrictEqual(progressOf(GOAL, null, 50 * DAY), { done: null, neededPerDay: null, onTrack: null })
  })

  it("followers at the start unknown: nothing known", () => {
    assert.deepStrictEqual(progressOf({ ...GOAL, startValue: null }, 1500, 50 * DAY), {
      done: null,
      neededPerDay: null,
      onTrack: null
    })
  })
})
