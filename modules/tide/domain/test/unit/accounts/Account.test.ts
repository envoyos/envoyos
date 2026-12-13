import { assert, describe, it } from "@effect/vitest"
import { AccountColour, AccountInput, Handle, nextColour } from "@envoyos/tide-domain/accounts/Account"
import * as Schema from "effect/Schema"

const sample = { handle: "sample123", colour: "#3b82f6", role: "project" }

describe("Handle", () => {
  it.each([
    ["sample123", true],
    ["namera_ai", true],
    ["a", true],
    ["fifteen_chars_x", true],
    ["sixteen_chars_xx", false],
    ["@sample123", false],
    ["has space", false],
    ["", false]
  ])("%s is a handle: %s", (input, expected) => {
    assert.strictEqual(Schema.is(Handle)(input), expected)
  })
})

describe("AccountColour", () => {
  it.each([
    ["#3b82f6", true],
    ["#000000", true],
    ["#3B82F6", false],
    ["#3b82f", false],
    ["3b82f6", false],
    ["blue", false]
  ])("%s is an account colour: %s", (input, expected) => {
    assert.strictEqual(Schema.is(AccountColour)(input), expected)
  })
})

describe("AccountInput", () => {
  const isInput = Schema.is(AccountInput)

  it("a handle, a colour and a role", () => {
    assert.isTrue(isInput(sample))
  })

  it("no role: still an input, the server takes main", () => {
    assert.isTrue(isInput({ handle: "namera_ai", colour: "#10b981" }))
  })

  it("refuses a role tide doesn't know", () => {
    assert.isFalse(isInput({ ...sample, role: "side" }))
  })
})

describe("nextColour", () => {
  it("the first colour no account has", () => {
    assert.strictEqual(nextColour(["#6461e8", "#e5484d"]), "#f76b15")
  })

  it("no accounts: the first", () => {
    assert.strictEqual(nextColour([]), "#6461e8")
  })

  it("every colour taken: the first", () => {
    assert.strictEqual(
      nextColour([
        "#6461e8",
        "#e5484d",
        "#f76b15",
        "#ffb224",
        "#46a758",
        "#12a594",
        "#0090ff",
        "#d6409f",
        "#8e4ec6",
        "#7c7d82"
      ]),
      "#6461e8"
    )
  })
})
