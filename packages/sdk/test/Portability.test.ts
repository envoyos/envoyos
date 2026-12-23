/**
 * The archive digest a backup carries, which any importer can check from the SDK alone.
 */
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { Digest } from "effect/crypto"

import { archiveDigest } from "../src/Portability.ts"

const manifest = {
  format: 1,
  application: "notes",
  records: [{
    origin: { app: "notes", kind: "note", id: "1", revision: 2 },
    content: { title: "Plan", body: "Ship" },
    attachments: [],
    links: []
  }],
  objects: []
} as const

describe("archiveDigest", () => {
  it.effect("keeps an exported archive's digest whatever the key order", () =>
    Effect.gen(function*() {
      const reordered = { ...manifest, records: [{ ...manifest.records[0], content: { body: "Ship", title: "Plan" } }] }

      // A change to this value makes every exported archive fail its integrity check.
      assert.strictEqual(
        yield* archiveDigest(manifest),
        "ee61c17dd019bee94e38018e53d6d4e8e26681ca7d6dc4a6074f6aa23da4cba1"
      )
      assert.strictEqual(yield* archiveDigest(reordered), yield* archiveDigest(manifest))
    }).pipe(Effect.provide(Digest.layerWebCrypto)))
})
