/**
 * The text form of a reference.
 */
import { assert, describe, it } from "@effect/vitest"
import { Option } from "effect"

import { format, parse, type Reference } from "../src/Resource.ts"

describe("Resource", () => {
  it("round-trips ids with slashes, percent signs and Unicode", () => {
    for (const id of ["1", "a/b", "100%", "%2F", "naïve café 🗂", "a b?c#d"]) {
      const reference: Reference = { app: "notes", kind: "note", id }
      const uri = format(reference)

      assert.strictEqual(uri.split("/").length, 5)
      assert.deepStrictEqual(parse(uri), Option.some(reference))
    }
  })

  it("rejects malformed and non-canonical text", () => {
    for (
      const uri of [
        "envoyos://Notes/x/1",
        "envoyos://notes/1",
        "envoyos://notes//1",
        "envoyos://notes/note/",
        "envoyos://notes/note/a/b",
        "envoyos://notes/note/%E0%A4%A",
        "envoyos://notes/note/%61",
        "envoyos://notes/note/%0A",
        "https://notes/note/1",
        "envoyos://public/note/1"
      ]
    ) {
      assert.isTrue(Option.isNone(parse(uri)), uri)
    }
  })
})
