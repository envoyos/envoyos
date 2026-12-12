import { assert, describe, it } from "@effect/vitest"
import { scenarioOf } from "../../../../src/preview/world/cast.ts"

describe("scenarioOf", () => {
  it("opens a synthetic workspace by default and accepts an empty workspace", () => {
    assert.strictEqual(scenarioOf(""), "heavy")
    assert.strictEqual(scenarioOf("newPerson"), "newPerson")
  })
})
