import { assert, describe, it } from "@effect/vitest"
import { isMissed, sinceOf, startDecision } from "@envoyos/tide-domain/cycles/Cycle"
import * as DateTime from "effect/DateTime"

const NOW = DateTime.makeUnsafe("2026-12-11T20:00:00Z")

describe("sinceOf", () => {
  it.each([
    ["no finished cycle: 24 hours ago", null, "2026-12-10T20:00:00.000Z"],
    ["one finished: its start", "2026-12-11T08:00:00Z", "2026-12-11T08:00:00.000Z"]
  ])("%s", (_name, lastStartedAt, expected) => {
    const last = lastStartedAt === null ? null : DateTime.makeUnsafe(lastStartedAt)

    assert.strictEqual(DateTime.formatIso(sinceOf(last, NOW)), expected)
  })
})

describe("startDecision", () => {
  it.each([
    ["none running: start", null, "start"],
    ["running for 2 hours 59 minutes: busy", "2026-12-11T17:01:00Z", "busy"],
    ["running for 3 hours: abandon and start", "2026-12-11T17:00:00Z", "abandonAndStart"]
  ])("%s", (_name, startedAt, expected) => {
    const running = startedAt === null ? null : { startedAt: DateTime.makeUnsafe(startedAt) }

    assert.strictEqual(startDecision(running, NOW), expected)
  })
})

describe("isMissed", () => {
  it.each([
    ["never finished: no", null, false],
    ["finished 13 hours ago with 14: no", "2026-12-11T07:00:00Z", false],
    ["finished 14 hours ago: yes", "2026-12-11T06:00:00Z", true]
  ])("%s", (_name, finishedAt, expected) => {
    const last = finishedAt === null ? null : DateTime.makeUnsafe(finishedAt)

    assert.strictEqual(isMissed(last, NOW, 14), expected)
  })
})
