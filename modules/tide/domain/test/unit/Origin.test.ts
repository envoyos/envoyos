import { assert, describe, it } from "@effect/vitest"
import { Origin } from "@envoyos/tide-domain/Origin"
import * as Schema from "effect/Schema"

describe("Origin", () => {
  it.each([
    ["the owner from a device", { kind: "owner", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" }, true],
    ["the cycle outside a cycle", { kind: "cycle", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" }, true],
    ["the cycle without its device", { kind: "cycle", cycleId: "cycle_01m9d3xr80f8dr5gymwqvafe69" }, false],
    ["the old user shape", { kind: "user" }, false]
  ])("%s decodes: %s", (_name, input, expected) => {
    assert.strictEqual(Schema.is(Origin)(input), expected)
  })
})
