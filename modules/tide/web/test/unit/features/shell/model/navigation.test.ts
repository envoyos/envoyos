import { assert, describe, it } from "@effect/vitest"
import { isAt, MORE, VIEWS } from "../../../../../src/features/shell/model/navigation.ts"

describe("navigation", () => {
  it("lists Home, Suggestions, Calendar, Growth and People as views", () => {
    assert.deepStrictEqual(VIEWS.map((screen) => screen.label), ["Home", "Suggestions", "Calendar", "Growth", "People"])
  })

  it("lists Ask tide, Library and Activity under More", () => {
    assert.deepStrictEqual(MORE.map((screen) => screen.label), ["Ask tide", "Library", "Activity"])
  })

  it("isAt matches a screen's own pages", () => {
    assert.deepStrictEqual(
      [isAt("/growth/posts/123", "/growth"), isAt("/growth", "/growth"), isAt("/growthy", "/growth")],
      [true, true, false]
    )
  })
})
