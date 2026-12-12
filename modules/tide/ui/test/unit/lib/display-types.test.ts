import { assert, describe, it } from "@effect/vitest"

import { DARK_INK, inkOn } from "../../../src/lib/display-types.ts"

describe("inkOn", () => {
  it.each([
    ["a dark fill: white", "#0a6fc0", "#ffffff"],
    ["blue #3b82f6, white only 3.7:1: near-black", "#3b82f6", DARK_INK],
    ["red #e5484d: near-black", "#e5484d", DARK_INK],
    ["upper-case hex reads the same", "#0A6FC0", "#ffffff"],
    ["not a hex colour: white", "rgb(0 0 0)", "#ffffff"]
  ])("%s", (_, fill, expected) => {
    assert.strictEqual(inkOn(fill), expected)
  })
})
