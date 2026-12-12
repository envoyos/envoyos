import { assert, describe, it } from "@effect/vitest"

import { pairingTimeLeft } from "../../../../src/tide/devices/pairing.tsx"

const EXPIRES = Date.parse("2026-12-12T12:10:00Z")

describe("pairingTimeLeft", () => {
  it.each([
    ["the full ten minutes", "2026-12-12T12:00:00Z", "10:00"],
    ["minutes and seconds", "2026-12-12T12:00:18Z", "9:42"],
    ["a part second rounds up", "2026-12-12T12:09:59.400Z", "0:01"],
    ["run out at the expiry", "2026-12-12T12:10:00Z", null],
    ["run out after it", "2026-12-12T12:15:00Z", null]
  ])("%s", (_, at, expected) => {
    assert.strictEqual(pairingTimeLeft(Date.parse(at), EXPIRES), expected)
  })
})
