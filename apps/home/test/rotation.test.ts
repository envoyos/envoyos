/**
 * Tests the wallpaper rotation schedule on the installation's wall clock.
 */
import { assert, it } from "@effect/vitest"
import { Option } from "effect"

import { decodeRotation, nextRotation, scheduled } from "../src/features/wallpapers/model/rotation.ts"

const slots = [{ at: "22:00", entry: "Night" }, { at: "06:00", entry: "Morning" }]

it("chooses the schedule slot on the installation's wall clock across midnight", () => {
  const cases = [
    ["2026-12-22T12:30:00Z", "Morning"], // 21:30 in Tokyo: the evening slot has not started yet.
    ["2026-12-22T14:30:00Z", "Night"], // 23:30 in Tokyo.
    ["2026-12-22T16:00:00Z", "Night"], // 01:00 the next day in Tokyo: the last slot carries over midnight.
    ["2026-12-22T21:30:00Z", "Morning"] // 06:30 in Tokyo.
  ] as const

  assert.deepStrictEqual(
    cases.map(([at]) => scheduled(slots, new Date(at), "Asia/Tokyo")),
    cases.map(([, entry]) => entry)
  )
})

it("waits for the next slot or midnight in the installation's zone", () => {
  const now = new Date("2026-12-22T14:30:00Z") // 23:30 in Tokyo

  assert.strictEqual(
    nextRotation(now, { interval: undefined, start: 0, times: [], daily: true, timeZone: "Asia/Tokyo" }),
    Date.parse("2026-12-22T15:00:00Z")
  )
  assert.strictEqual(
    nextRotation(now, { interval: undefined, start: 0, times: ["06:00"], daily: false, timeZone: "Asia/Tokyo" }),
    Date.parse("2026-12-22T21:00:00Z")
  )
})

it("decodes a saved rotation that lacks newer fields, and refuses an unpadded slot time", () => {
  const saved = decodeRotation(
    JSON.stringify({ playlist: ["garden", "still"], schedule: [{ at: "07:00", entry: "orbit" }] })
  )

  assert.deepStrictEqual(Option.getOrUndefined(saved), {
    playlist: ["garden", "still"],
    schedule: [{ at: "07:00", entry: "orbit" }],
    interval: 30,
    random: false,
    start: 0,
    dark: "orbit"
  })
  assert.isTrue(Option.isNone(decodeRotation(JSON.stringify({ schedule: [{ at: "7:00", entry: "orbit" }] }))))
})
