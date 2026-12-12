import { assert, describe, it } from "@effect/vitest"
import { zoneLabel, zoneOffset } from "../../../../../src/features/settings/model/timeZones.ts"

describe("zoneLabel", () => {
  it.each([
    ["a city and its region", "Europe/London", "London, Europe"],
    ["nested regions, underscores as spaces", "America/Argentina/Buenos_Aires", "Buenos Aires, America, Argentina"],
    ["an old name, as the city is called now", "Asia/Calcutta", "Kolkata, Asia"],
    ["no region", "UTC", "UTC"]
  ])("%s", (_, zone, expected) => {
    assert.strictEqual(zoneLabel(zone), expected)
  })
})

describe("zoneOffset", () => {
  it.each([
    ["half an hour past", "Asia/Kolkata", "GMT+5:30"],
    ["summer time in London", "Europe/London", "GMT+1"],
    ["no offset", "UTC", "GMT"]
  ])("%s", (_, zone, expected) => {
    assert.strictEqual(zoneOffset(zone, new Date(Date.UTC(2026, 6, 1, 12, 0))), expected)
  })
})
