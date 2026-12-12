import { assert, describe, it } from "@effect/vitest"
import {
  canMove,
  expiryWhenScheduled,
  lastOpenStatus,
  restorable,
  type SuggestionStatus
} from "@envoyos/tide-domain/suggestions/Lifecycle"
import * as DateTime from "effect/DateTime"

const ALL: ReadonlyArray<SuggestionStatus> = [
  "proposed",
  "kept",
  "scheduled",
  "posted",
  "skipped",
  "expired",
  "withdrawn"
]

describe("canMove", () => {
  // Every pair: the allowed moves listed, every other refused.
  const allowed = new Set([
    "proposed>kept",
    "proposed>scheduled",
    "proposed>posted",
    "proposed>skipped",
    "proposed>expired",
    "proposed>withdrawn",
    "kept>scheduled",
    "kept>posted",
    "kept>skipped",
    "kept>expired",
    "scheduled>kept",
    "scheduled>scheduled",
    "scheduled>posted",
    "scheduled>skipped",
    "scheduled>expired",
    "posted>proposed",
    "posted>kept",
    "posted>scheduled",
    "skipped>proposed"
  ])

  it.each(ALL.flatMap((from) => ALL.map((to) => [from, to, allowed.has(`${from}>${to}`)] as const)))(
    "%s to %s: %s",
    (from, to, expected) => {
      assert.strictEqual(canMove(from, to), expected)
    }
  )
})

describe("lastOpenStatus", () => {
  it.each([
    ["created then posted: proposed", ["created", "posted"], "proposed"],
    ["kept, edited, then posted: kept", ["created", "kept", "edited", "posted"], "kept"],
    ["scheduled, unscheduled, then posted: kept", ["created", "scheduled", "unscheduled", "posted"], "kept"],
    [
      "posted, unposted, scheduled, posted: scheduled",
      ["created", "posted", "unposted", "scheduled", "posted"],
      "scheduled"
    ],
    ["skipped, restored, posted by the owner then filled: proposed", [
      "created",
      "skipped",
      "restored",
      "posted",
      "posted"
    ], "proposed"]
  ])("%s", (_name, kinds, expected) => {
    assert.strictEqual(lastOpenStatus(kinds.map((kind) => ({ data: { kind } }))), expected)
  })
})

describe("restorable", () => {
  const skippedAt = DateTime.makeUnsafe("2026-12-01T09:00:00Z")

  it.each([
    ["skipped 6 days ago: yes", "2026-12-07T09:00:00Z", true],
    ["skipped exactly 7 days ago: yes", "2026-12-08T09:00:00Z", true],
    ["skipped 7 days and a minute ago: no", "2026-12-08T09:01:00Z", false]
  ])("%s", (_name, now, expected) => {
    assert.strictEqual(restorable(skippedAt, DateTime.makeUnsafe(now)), expected)
  })
})

describe("expiryWhenScheduled", () => {
  const expiresAt = DateTime.makeUnsafe("2026-12-20T18:00:00Z")

  it.each([
    ["scheduled days before it expires: its expiry kept", "2026-12-12T09:00:00Z", "UTC", "2026-12-20T18:00:00.000Z"],
    [
      "scheduled earlier on the day it expires: the end of that day",
      "2026-12-20T09:00:00Z",
      "UTC",
      "2026-12-20T23:59:59.999Z"
    ],
    [
      "scheduled after it expires: the end of the scheduled day",
      "2027-01-04T09:00:00Z",
      "UTC",
      "2027-01-04T23:59:59.999Z"
    ],
    [
      "scheduled at 22:00 in New York, past its expiry: the end of that day there",
      "2026-12-21T03:00:00Z",
      "America/New_York",
      "2026-12-21T04:59:59.999Z"
    ]
  ])("%s", (_name, at, timeZone, expected) => {
    assert.strictEqual(
      DateTime.formatIso(expiryWhenScheduled(expiresAt, DateTime.makeUnsafe(at), timeZone)),
      expected
    )
  })
})
