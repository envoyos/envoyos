import { assert, describe, it } from "@effect/vitest"
import { ShareFragment } from "@envoyos/protocol/Sharing"
import { Schema } from "effect"
import { randomBytes, randomUUID } from "node:crypto"

describe("ShareFragment", () => {
  it("reads a public share's id and a link share's id and token, and nothing else", () => {
    const id = randomUUID()
    const link = id + "." + randomBytes(32).toString("base64url")

    assert.strictEqual(Schema.decodeUnknownSync(ShareFragment)(id), id)
    assert.strictEqual(Schema.decodeUnknownSync(ShareFragment)(link), link)
    for (const fragment of [link + ".v2", id + ".short", "not-a-share", id + "."]) {
      assert.isFalse(Schema.is(ShareFragment)(fragment), fragment)
    }
  })
})
