/**
 * The signing tags of the reference and document protocols, which Core and every provider must agree on.
 */
import { assert, describe, it } from "@effect/vitest"

import { resolveProtocol, resolveTags } from "../src/References.ts"
import { documentTags } from "../src/Sharing.ts"

describe("protocol tags", () => {
  it("keeps the tags of reference resolution protocol 1 and of shared documents", () => {
    // A change to these values breaks every deployed provider. Bump the protocol and add new tags instead.
    assert.strictEqual(resolveProtocol, 1)
    assert.deepStrictEqual(resolveTags, { query: "envoyos:resolve:1:", reply: "envoyos:resolved:1:" })
    assert.deepStrictEqual(documentTags, { query: "envoyos:document:1:", view: "envoyos:view:1:" })
  })
})
