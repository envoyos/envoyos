import { assert, describe, it } from "@effect/vitest"
import { AccountId } from "@envoyos/tide-domain/Ids"
import { hasPassed, heldBack, pauseFor, sendableAt } from "@envoyos/tide-domain/notifications/Notification"
import { DEFAULT_NOTIFICATIONS } from "@envoyos/tide-domain/settings/Settings"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"

describe("sendableAt", () => {
  const overnight = { from: "23:00", to: "08:00" }

  it.each([
    [
      "no quiet hours: now",
      { timeZone: "UTC", quietHours: null, pausedUntil: null },
      "2026-12-09T03:00:00Z",
      "2026-12-09T03:00:00.000Z"
    ],
    [
      "outside quiet hours: now",
      { timeZone: "UTC", quietHours: overnight, pausedUntil: null },
      "2026-12-09T12:00:00Z",
      "2026-12-09T12:00:00.000Z"
    ],
    [
      "overnight quiet hours, before midnight: their end the next morning",
      { timeZone: "Asia/Kolkata", quietHours: overnight, pausedUntil: null },
      "2026-12-09T18:00:00Z",
      "2026-12-10T02:30:00.000Z"
    ],
    [
      "overnight quiet hours, after midnight: their end that morning",
      { timeZone: "Asia/Kolkata", quietHours: overnight, pausedUntil: null },
      "2026-12-09T20:00:00Z",
      "2026-12-10T02:30:00.000Z"
    ],
    [
      "paused: the pause's end",
      { timeZone: "UTC", quietHours: null, pausedUntil: DateTime.makeUnsafe("2026-12-09T10:00:00Z") },
      "2026-12-09T09:00:00Z",
      "2026-12-09T10:00:00.000Z"
    ],
    [
      "a pause that has ended: now",
      { timeZone: "UTC", quietHours: null, pausedUntil: DateTime.makeUnsafe("2026-12-09T08:00:00Z") },
      "2026-12-09T09:00:00Z",
      "2026-12-09T09:00:00.000Z"
    ],
    [
      "a pause that ends inside quiet hours: the end of quiet hours",
      { timeZone: "UTC", quietHours: overnight, pausedUntil: DateTime.makeUnsafe("2026-12-10T01:00:00Z") },
      "2026-12-09T20:00:00Z",
      "2026-12-10T08:00:00.000Z"
    ],
    [
      "quiet hours on the day clocks go forward in New York: 08:00 is on summer time",
      { timeZone: "America/New_York", quietHours: overnight, pausedUntil: null },
      "2026-03-08T05:30:00Z",
      "2026-03-08T12:00:00.000Z"
    ]
  ])("%s", (_, clock, instant, expected) => {
    assert.strictEqual(DateTime.formatIso(sendableAt(clock, DateTime.makeUnsafe(instant))), expected)
  })
})

describe("heldBack", () => {
  const ONE = AccountId.make("account_01j9zk3m5q7r9t2v4x6y8b0d1f")
  const TWO = AccountId.make("account_01j9zk3m5q7r9t2v4x6y8b0d1g")
  const replyWindow = { kind: "replyWindow", accountId: null } as const
  const none = { total: 0, byKind: {} }

  it("a scheduled reminder bypasses the daily cap", () => {
    const settings = {
      ...DEFAULT_NOTIFICATIONS,
      dailyCap: 1,
      alerts: { ...DEFAULT_NOTIFICATIONS.alerts, replyWindow: false }
    }

    const held = heldBack(settings, { kind: "reminder", accountId: null }, { total: 50, byKind: {} })

    assert.strictEqual(held, null)
  })

  it("an alert switched off: off", () => {
    const settings = { ...DEFAULT_NOTIFICATIONS, alerts: { ...DEFAULT_NOTIFICATIONS.alerts, replyWindow: false } }

    assert.strictEqual(heldBack(settings, replyWindow, none), "off")
  })

  it("an alert about a muted account: muted", () => {
    const account = ONE
    const settings = { ...DEFAULT_NOTIFICATIONS, mutedAccounts: [account] }

    assert.strictEqual(heldBack(settings, { kind: "replyWindow", accountId: account }, none), "muted")
  })

  it("an alert about another account than the muted one: sent", () => {
    const settings = { ...DEFAULT_NOTIFICATIONS, mutedAccounts: [ONE] }

    assert.strictEqual(heldBack(settings, { kind: "replyWindow", accountId: TWO }, none), null)
  })

  it("the daily cap reached: dailyCap", () => {
    const settings = { ...DEFAULT_NOTIFICATIONS, dailyCap: 3 }

    assert.strictEqual(heldBack(settings, { kind: "brief", accountId: null }, { total: 3, byKind: {} }), "dailyCap")
  })

  it("one under the daily cap: sent", () => {
    const settings = { ...DEFAULT_NOTIFICATIONS, dailyCap: 3 }

    assert.strictEqual(heldBack(settings, { kind: "brief", accountId: null }, { total: 2, byKind: {} }), null)
  })

  it("three milestones today: kindCap", () => {
    const milestone = { kind: "milestone", accountId: null } as const

    assert.strictEqual(heldBack(DEFAULT_NOTIFICATIONS, milestone, { total: 3, byKind: { milestone: 3 } }), "kindCap")
  })

  it("two milestones today: sent", () => {
    const milestone = { kind: "milestone", accountId: null } as const

    assert.strictEqual(heldBack(DEFAULT_NOTIFICATIONS, milestone, { total: 2, byKind: { milestone: 2 } }), null)
  })

  it("a kind with no cap of its own is held by the daily cap alone", () => {
    const sent = { total: 10, byKind: { brief: 10 } }

    assert.strictEqual(heldBack(DEFAULT_NOTIFICATIONS, { kind: "brief", accountId: null }, sent), null)
  })

  it("nothing in the way: sent", () => {
    assert.strictEqual(heldBack(DEFAULT_NOTIFICATIONS, replyWindow, none), null)
  })
})

describe("hasPassed", () => {
  it.each([
    ["before the time", "2026-12-09T07:29:00Z", "UTC", false],
    ["at the time", "2026-12-09T07:30:00Z", "UTC", true],
    ["after the time", "2026-12-09T07:31:00Z", "UTC", true],
    ["on the user's clock, not UTC (02:00 UTC is 07:30 in Kolkata)", "2026-12-09T02:00:00Z", "Asia/Kolkata", true],
    ["on the user's clock, not UTC (01:59 UTC is 07:29 in Kolkata)", "2026-12-09T01:59:00Z", "Asia/Kolkata", false],
    ["an unknown time zone: never", "2026-12-09T12:00:00Z", "Mars/Olympus", false]
  ])("%s", (_, instant, timeZone, expected) => {
    assert.strictEqual(hasPassed(DateTime.makeUnsafe(instant), timeZone, "07:30"), expected)
  })
})

describe("pauseFor", () => {
  it.each([
    ["nothing: an hour", "", Duration.hours(1)],
    ["30m", "30m", Duration.minutes(30)],
    ["2h", "2h", Duration.hours(2)],
    ["1d", "1d", Duration.days(1)],
    ["words and spaces", " 3 Hours ", Duration.hours(3)],
    ["30 days, the longest", "30d", Duration.days(30)],
    ["off", "off", "off"],
    ["resume", "resume", "off"],
    ["31 days: too long", "31d", null],
    ["0 hours: nothing to pause", "0h", null],
    ["not a duration", "soon", null]
  ])("%s", (_, text, expected) => {
    assert.deepStrictEqual(pauseFor(text), expected)
  })
})
