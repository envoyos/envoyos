/**
 * The sealed byte layout is stored at rest, so a value sealed by this release must keep opening in later ones.
 */
import { assert, it } from "@effect/vitest"

import { open, seal } from "../src/Seal.ts"

const key = Buffer.alloc(32, 7)
const record = Buffer.from("record")

// Version 1 sealed with a fixed nonce by plain `node:crypto`, independent of `seal`.
const golden = Buffer.from("AQEBAQEBAQEBAQEBARGO5dP10cx-vbW1TwRSCEXeIk2VZmQ5WyNaiRV3d5gr", "base64url")

it("opens a version 1 value sealed by this release", () => {
  assert.strictEqual(open(key, golden, record).toString(), "golden plaintext")
})

it("opens what it seals only with the same associated data", () => {
  const sealed = seal(key, "a secret", record)

  assert.strictEqual(sealed[0], 1)
  assert.strictEqual(open(key, sealed, record).toString(), "a secret")
  assert.throws(() => open(key, sealed, Buffer.from("another record")))
})

it("refuses a value cut down to a 4-byte tag", () => {
  const sealed = seal(key, "")
  const truncated = sealed.subarray(0, sealed.length - 12)

  assert.throws(() => open(key, truncated))
})

it("refuses an unknown version", () => {
  const future = Buffer.from(golden)
  future[0] = 2

  assert.throws(() => open(key, future, record))
})
