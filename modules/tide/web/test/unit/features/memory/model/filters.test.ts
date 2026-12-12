import { assert, describe, it } from "@effect/vitest"
import { memorySearchOf, withFilter } from "../../../../../src/features/memory/model/filters.ts"

describe("memorySearchOf", () => {
  it("drops a filter that no longer reads", () => {
    assert.deepStrictEqual(memorySearchOf({ scope: "person", kind: "note", status: "retired" }), {
      scope: "person",
      status: "retired"
    })
  })
})

describe("withFilter", () => {
  it("leaves out defaults", () => {
    assert.deepStrictEqual(withFilter({ scope: "person", kind: "lesson" }, "kind", "all"), { scope: "person" })
  })
})
