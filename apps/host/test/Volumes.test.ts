/**
 * Tests which retired database volumes the prune command may remove.
 */
import { assert, describe, it } from "@effect/vitest"

import { removable, type Retired } from "../src/Volumes.ts"

const current = "os-0123456789abcdef-1111111111111111"
const previous = "os-0123456789abcdef-2222222222222222"
const old = "os-0123456789abcdef-3333333333333333"
const state = { current: { signed: "", volume: current }, previous: { signed: "", volume: previous } }
const day = 86_400_000
const now = 30 * day

describe("removable", () => {
  const cases: ReadonlyArray<{
    readonly name: string
    readonly retired: Retired
    readonly backup: number | null
    readonly expected: ReadonlyArray<string>
  }> = [
    {
      name: "removes a displaced volume retired before the last backup",
      retired: { volume: old, retiredAt: now - 2 * day, reason: "displaced" },
      backup: now - day,
      expected: [old]
    },
    {
      name: "keeps a displaced volume retired after the last backup and younger than 7 days",
      retired: { volume: old, retiredAt: now - day, reason: "displaced" },
      backup: now - 2 * day,
      expected: []
    },
    {
      name: "keeps a displaced volume when no backup ever completed",
      retired: { volume: old, retiredAt: now - day, reason: "displaced" },
      backup: null,
      expected: []
    },
    {
      name: "removes a displaced volume after 7 days without a later backup",
      retired: { volume: old, retiredAt: now - 7 * day, reason: "displaced" },
      backup: null,
      expected: [old]
    },
    {
      name: "keeps a failed-update volume younger than 7 days, even after a backup",
      retired: { volume: old, retiredAt: now - 6 * day, reason: "failed-update" },
      backup: now - day,
      expected: []
    },
    {
      name: "removes a failed-update volume after 7 days",
      retired: { volume: old, retiredAt: now - 7 * day, reason: "failed-update" },
      backup: null,
      expected: [old]
    },
    {
      name: "never removes the current slot's volume",
      retired: { volume: current, retiredAt: now - 8 * day, reason: "displaced" },
      backup: now - day,
      expected: []
    },
    {
      name: "never removes the previous slot's volume",
      retired: { volume: previous, retiredAt: now - 8 * day, reason: "failed-update" },
      backup: now - day,
      expected: []
    }
  ]

  it.each(cases)("$name", ({ retired, backup, expected }) => {
    assert.deepStrictEqual(removable([retired], state, backup, now), expected)
  })
})
