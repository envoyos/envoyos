// @vitest-environment happy-dom
/**
 * What a browser keeps for the next visit's first frame.
 */
import { assert, it } from "@effect/vitest"
import { Option, Schema } from "effect"

import { remembered } from "../src/Remembered.ts"

it("gives the next visit the last value, and nothing once its shape changed", () => {
  const key = "test.identity"
  const identity = () => remembered(key, Schema.Struct({ name: Schema.NullOr(Schema.String) }))

  try {
    assert.isTrue(Option.isNone(identity().read()))

    identity().write({ name: "Studio" })
    assert.deepStrictEqual(identity().read(), Option.some({ name: "Studio" }))
    assert.isTrue(Option.isNone(remembered(key, Schema.Struct({ title: Schema.String })).read()))
  } finally {
    localStorage.removeItem(key)
  }
})
