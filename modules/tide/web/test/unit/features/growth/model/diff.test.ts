import { assert, describe, it } from "@effect/vitest"
import { diffWords } from "../../../../../src/features/growth/model/diff.ts"

describe("diffWords", () => {
  it("the same text: one shared part", () => {
    assert.deepStrictEqual(diffWords("Shipped it today.", "Shipped it today."), [
      { kind: "same", text: "Shipped it today." }
    ])
  })

  it("a word swapped: the draft's cut, the post's added, the rest shared", () => {
    assert.deepStrictEqual(diffWords("It took four days.", "It took five days."), [
      { kind: "same", text: "It took " },
      { kind: "removed", text: "four " },
      { kind: "added", text: "five " },
      { kind: "same", text: "days." }
    ])
  })

  it("words added at the end", () => {
    assert.deepStrictEqual(diffWords("Shipped.", "Shipped. Finally."), [
      { kind: "same", text: "Shipped. " },
      { kind: "added", text: "Finally." }
    ])
  })

  it("a line break moved: the words still count as shared", () => {
    assert.deepStrictEqual(diffWords("One two", "One\ntwo"), [{ kind: "same", text: "One\ntwo" }])
  })

  it("an empty draft: everything added", () => {
    assert.deepStrictEqual(diffWords("", "New post"), [{ kind: "added", text: "New post" }])
  })
})
