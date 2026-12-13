import { assert, describe, it } from "@effect/vitest"
import { UserName } from "@envoyos/tide-domain/users/User"
import * as Schema from "effect/Schema"

describe("UserName", () => {
  it.each([
    ["Morgan", true],
    ["x".repeat(50), true],
    ["x".repeat(51), false],
    ["", false],
    [" Morgan", false]
  ])("%j is a user name: %s", (input, expected) => {
    assert.strictEqual(Schema.is(UserName)(input), expected)
  })
})
