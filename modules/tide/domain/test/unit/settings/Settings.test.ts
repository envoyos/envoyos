import { assert, describe, it } from "@effect/vitest"
import { DEFAULT_NOTIFICATIONS, isQuiet, QuietHours, Settings, TimeZone } from "@envoyos/tide-domain/settings/Settings"
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"

describe("TimeZone", () => {
  it.each([
    ["Asia/Kolkata", true],
    ["Europe/London", true],
    ["UTC", true],
    ["Mars/Olympus", false],
    ["+05:30", false],
    ["", false]
  ])("%s is a time zone: %s", (input, expected) => {
    assert.strictEqual(Schema.is(TimeZone)(input), expected)
  })
})

describe("QuietHours", () => {
  it.each([
    [{ from: "23:00", to: "08:00" }, true],
    [{ from: "13:00", to: "14:30" }, true],
    [{ from: "08:00", to: "08:00" }, false],
    [{ from: "24:00", to: "08:00" }, false],
    [{ from: "8:00", to: "09:00" }, false]
  ])("%j are quiet hours: %s", (input, expected) => {
    assert.strictEqual(Schema.is(QuietHours)(input), expected)
  })
})

describe("isQuiet", () => {
  const overnight = { timeZone: "Asia/Kolkata", quietHours: { from: "23:00", to: "08:00" } }
  const lunch = { timeZone: "UTC", quietHours: { from: "13:00", to: "14:00" } }
  const london = { timeZone: "Europe/London", quietHours: { from: "22:00", to: "07:00" } }

  it.each([
    ["overnight, before midnight (23:30 in Kolkata)", overnight, "2026-12-09T18:00:00Z", true],
    ["overnight, after midnight (01:30)", overnight, "2026-12-09T20:00:00Z", true],
    ["overnight, at its start (23:00)", overnight, "2026-12-09T17:30:00Z", true],
    ["overnight, at its end (08:00)", overnight, "2026-12-10T02:30:00Z", false],
    ["overnight, in the day (11:30)", overnight, "2026-12-09T06:00:00Z", false],
    ["within the day, inside (13:30)", lunch, "2026-12-09T13:30:00Z", true],
    ["within the day, outside (14:00)", lunch, "2026-12-09T14:00:00Z", false],
    ["London in summer time (22:30 BST is 21:30 UTC)", london, "2026-07-01T21:30:00Z", true],
    ["London in winter (21:30 GMT)", london, "2026-12-01T21:30:00Z", false],
    ["no quiet hours", { timeZone: "UTC", quietHours: null }, "2026-12-09T03:00:00Z", false]
  ])("%s", (_, settings, at, expected) => {
    assert.strictEqual(isQuiet(settings, DateTime.makeUnsafe(at)), expected)
  })
})

describe("Settings, as stored before 2026-12-11", () => {
  it("settings without a capture retention: captures kept forever", () => {
    const decoded = Schema.decodeUnknownSync(Settings)({
      timeZone: "UTC",
      quietHours: null,
      notifications: DEFAULT_NOTIFICATIONS
    })

    assert.isNull(decoded.captureRetentionDays)
  })
})
