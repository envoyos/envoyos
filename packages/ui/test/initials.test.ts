import { assert, describe, it } from "@effect/vitest"

import { initialsOf } from "../src/lib/initials.ts"

describe("initialsOf", () => {
  it("takes the first whole character, skipping a leading @", () => {
    assert.deepStrictEqual(
      [initialsOf("😀 Ana"), initialsOf("@ana"), initialsOf("élodie"), initialsOf("")],
      ["😀", "A", "É", ""]
    )
  })
})
