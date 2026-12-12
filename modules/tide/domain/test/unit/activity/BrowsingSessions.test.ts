import { assert, describe, it } from "@effect/vitest"
import { engagedShare, sessionStyle } from "@envoyos/tide-domain/activity/BrowsingSessions"

describe("sessionStyle", () => {
  it.each(
    [
      [{ read: 40, engaged: 0 }, "scrolling"],
      [{ read: 10, engaged: 0 }, "scrolling"],
      [{ read: 9, engaged: 0 }, "reading"],
      [{ read: 0, engaged: 0 }, "reading"],
      [{ read: 40, engaged: 1 }, "engaging"],
      [{ read: 0, engaged: 2 }, "engaging"]
    ] as const
  )("%o: %s", (session, style) => {
    assert.strictEqual(sessionStyle(session), style)
  })
})

describe("engagedShare", () => {
  it.each(
    [
      [{ read: 20, engaged: 5 }, 0.25],
      [{ read: 2, engaged: 4 }, 1],
      [{ read: 0, engaged: 3 }, null]
    ] as const
  )("%o: %s", (session, share) => {
    assert.strictEqual(engagedShare(session), share)
  })
})
