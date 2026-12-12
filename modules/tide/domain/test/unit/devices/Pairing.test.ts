import { assert, describe, it } from "@effect/vitest"
import {
  formatPairingCode,
  type PairingCode,
  pairingCodeFrom,
  pairingCodeOf
} from "@envoyos/tide-domain/devices/Pairing"
import * as Option from "effect/Option"

describe("formatPairingCode", () => {
  it("formats a code as ABCD-2345", () => {
    assert.strictEqual(formatPairingCode("ABCD2345" as PairingCode), "ABCD-2345")
  })
})

describe("pairingCodeOf", () => {
  it.each<[string, string, Option.Option<string>]>([
    ["reads a code typed with its dash in lower case", " abcd-2345 ", Option.some("ABCD2345")],
    ["refuses a code with an O", "ABCO2345", Option.none()],
    ["refuses a code with a 1", "ABCD2341", Option.none()],
    ["refuses seven characters", "ABCD234", Option.none()]
  ])("%s", (_name, typed, expected) => {
    assert.deepStrictEqual(pairingCodeOf(typed), expected)
  })
})

describe("pairingCodeFrom", () => {
  it.each<[string, ReadonlyArray<number>, string]>([
    ["makes AAAAAAAA from zero bits", [0, 0, 0, 0, 0], "AAAAAAAA"],
    ["makes 99999999 from every bit set", [255, 255, 255, 255, 255], "99999999"]
  ])("%s", (_name, bytes, expected) => {
    assert.strictEqual(pairingCodeFrom(new Uint8Array(bytes)), expected)
  })
})
