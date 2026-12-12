import { assert, describe, it } from "@effect/vitest"
import { viewerIdOf } from "../../../src/background/Viewer.ts"

describe("viewerIdOf", () => {
  it.each([
    ["X's encoded value", "u%3D1257435621771141120", "1257435621771141120"],
    ["decoded", "u=1257435621771141120", "1257435621771141120"],
    ["quoted", "\"u=42\"", "42"],
    ["something else", "v%3D42", null],
    ["not numeric", "u%3Dabc", null],
    ["badly encoded", "u%3", null]
  ])("%s", (_name, cookie, expected) => {
    assert.strictEqual(viewerIdOf(cookie), expected)
  })

  it("no cookie (signed out): none", () => {
    assert.strictEqual(viewerIdOf(undefined), null)
  })
})
