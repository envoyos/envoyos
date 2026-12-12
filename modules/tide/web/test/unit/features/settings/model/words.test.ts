import { assert, describe, it } from "@effect/vitest"
import {
  agoWords,
  cycleLength,
  pauseEnd,
  quietHoursWords,
  scopeWords
} from "../../../../../src/features/settings/model/words.ts"

const NOW = new Date(Date.UTC(2026, 11, 10, 12, 0))

describe("agoWords", () => {
  it.each([
    ["under a minute", new Date(Date.UTC(2026, 11, 10, 11, 59, 30)), "just now"],
    ["minutes", new Date(Date.UTC(2026, 11, 10, 11, 48)), "12 minutes ago"],
    ["hours", new Date(Date.UTC(2026, 11, 10, 9, 0)), "3 hours ago"],
    ["days", new Date(Date.UTC(2026, 11, 7, 12, 0)), "3 days ago"]
  ])("%s", (_, at, expected) => {
    assert.strictEqual(agoWords(at, NOW), expected)
  })
})

describe("scopeWords", () => {
  it.each([
    ["read alone", ["read"] as const, "Reads"],
    ["read and write", ["write", "read"] as const, "Reads and writes"],
    ["ingest alone", ["ingest"] as const, "Uploads captures"],
    ["three", ["ingest", "read", "write"] as const, "Reads, writes and uploads captures"],
    ["the extension's", ["ingest", "read", "ask"] as const, "Reads, uploads captures and asks tide"]
  ])("%s", (_, scopes, expected) => {
    assert.strictEqual(scopeWords(scopes), expected)
  })
})

describe("quietHoursWords", () => {
  it("hours set: from and to", () => {
    assert.strictEqual(quietHoursWords({ from: "23:00", to: "07:00" }), "From 23:00 to 07:00")
  })

  it("none: off", () => {
    assert.strictEqual(quietHoursWords(null), "Off")
  })
})

describe("cycleLength", () => {
  const STARTED = new Date(Date.UTC(2026, 11, 10, 8, 0))

  it.each([
    ["minutes", new Date(Date.UTC(2026, 11, 10, 8, 6, 20)), "6 min"],
    ["under a minute", new Date(Date.UTC(2026, 11, 10, 8, 0, 25)), "under a minute"],
    ["unfinished", null, null]
  ])("%s", (_, finished, expected) => {
    assert.strictEqual(cycleLength(STARTED, finished), expected)
  })
})

describe("pauseEnd", () => {
  it("eight hours from now", () => {
    assert.deepStrictEqual(pauseEnd(NOW.getTime(), 8), new Date(Date.UTC(2026, 11, 10, 20, 0)))
  })
})
