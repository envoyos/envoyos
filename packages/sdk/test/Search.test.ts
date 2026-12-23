/**
 * Which record ids and paths a search projection accepts, against references, events and archives.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import { Publication } from "../src/Events.ts"
import { EventDelivery } from "../src/Operations.ts"
import { ObjectFile } from "../src/Portability.ts"
import { Reference } from "../src/Resource.ts"
import { Projection } from "../src/Search.ts"

const origin = "https://notes.example.org"
const accepted = Schema.is(Projection.fields.path)

describe("record ids", () => {
  it("accepts an id in a reference exactly when a projection, an event and an archive record accept it", () => {
    const formats = {
      reference: Schema.is(Reference.fields.id),
      projection: Schema.is(Projection.fields.id),
      event: Schema.is(Publication.fields.id),
      delivery: Schema.is(EventDelivery.fields.resource.fields.id),
      archive: Schema.is(ObjectFile.fields.id)
    }

    for (const id of [
      "1",
      "post_01h",
      "a:b",
      "user@example.org",
      "a/b",
      "naïve café",
      "x".repeat(256),
      "",
      "x".repeat(257),
      "a\nb"
    ]) {
      const verdicts = Object.values(formats).map((is) => is(id))

      assert.isTrue(verdicts.every((verdict) => verdict === verdicts[0]), JSON.stringify(id))
    }
  })
})

describe("Projection path", () => {
  it("accepts ordinary paths with dots, encoded segments and a query", () => {
    for (const path of ["/", "/files/report.pdf", "/notes/a%20b", "/notes/1?view=full", "/a/b#c"]) {
      assert.isTrue(accepted(path), path)
    }
  })

  it("refuses paths that leave the provider's origin", () => {
    for (const path of [
      "//evil.example",
      "/\\evil.example",
      "/\\\\evil",
      "javascript:alert(1)",
      "https://evil.example",
      "@evil",
      "/\t/evil",
      ""
    ]) {
      assert.isFalse(accepted(path), path)
    }
  })

  it.prop("keeps the provider's origin for every path it accepts", { tail: Schema.String }, ({ tail }) => {
    for (const path of ["/" + tail, tail]) {
      if (accepted(path) && new URL(origin + path).origin !== origin) return false
    }

    return true
  })
})
