import { assert, describe, it } from "@effect/vitest"
import { tabOf } from "../../../../../src/features/growth/model/tabs.ts"

describe("tabOf", () => {
  it("Overview at /growth", () => {
    assert.strictEqual(tabOf("/growth"), "/growth")
  })

  it("Overview ignores a trailing slash", () => {
    assert.strictEqual(tabOf("/growth/"), "/growth")
  })

  it("a tab at its own path", () => {
    assert.strictEqual(tabOf("/growth/what-works"), "/growth/what-works")
  })

  it("a post page belongs to Posts", () => {
    assert.strictEqual(tabOf("/growth/posts/1234"), "/growth/posts")
  })

  it("a path outside Growth belongs to no tab", () => {
    assert.strictEqual(tabOf("/home"), undefined)
  })
})
