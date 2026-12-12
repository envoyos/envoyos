import { assert, describe, it } from "@effect/vitest"
import { sectionAt } from "../../../../../src/features/settings/model/sections.ts"

describe("sectionAt", () => {
  it.each([
    ["a section", "/settings/devices", "Devices"],
    ["memory", "/settings/memory", "Memory"],
    ["below a section", "/settings/security/log", "Security"],
    ["the list", "/settings", undefined],
    ["a path that only starts the same", "/settings/devicesx", undefined]
  ])("%s", (_, pathname, expected) => {
    assert.strictEqual(sectionAt(pathname)?.label, expected)
  })
})
