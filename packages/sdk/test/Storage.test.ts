/**
 * Which uploads the storage contract admits.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import { Upload } from "../src/Storage.ts"

const upload = {
  key: "photo-1",
  name: "photo.jpg",
  mediaType: "image/jpeg",
  bytes: 1024,
  sha256: "a".repeat(64)
}

describe("Storage", () => {
  it("accepts an upload that core admits", () => {
    assert.isTrue(Schema.is(Upload)(upload))
  })

  it.each([
    ["a negative size", { bytes: -1 }],
    ["a malformed digest", { sha256: "x" }],
    ["a control character in the name", { name: "photo\u0000.jpg" }]
  ])("rejects an upload with %s", (_, change) => {
    assert.isFalse(Schema.is(Upload)({ ...upload, ...change }))
  })
})
