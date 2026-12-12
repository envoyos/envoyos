import { assert, describe, it } from "@effect/vitest"
import { DeviceName, DeviceScopes } from "@envoyos/tide-domain/devices/Device"
import * as Schema from "effect/Schema"

describe("DeviceScopes", () => {
  it.each([
    [["ingest"], true],
    [["read", "write", "admin"], true],
    [[], false],
    [["read", "read"], false],
    [["delete"], false]
  ])("%j are a device's scopes: %s", (input, expected) => {
    assert.strictEqual(Schema.is(DeviceScopes)(input), expected)
  })
})

describe("DeviceName", () => {
  it.each([
    ["Helium on MacBook", true],
    ["x".repeat(50), true],
    ["x".repeat(51), false],
    ["", false],
    [" T3", false]
  ])("%j is a device's name: %s", (input, expected) => {
    assert.strictEqual(Schema.is(DeviceName)(input), expected)
  })
})
