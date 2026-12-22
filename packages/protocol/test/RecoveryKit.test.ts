/**
 * Recovery kit key handling.
 */
import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { decryptKit, kitMagic, prepareKit } from "@envoyos/protocol/RecoveryKit"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Redacted } from "effect"

const passphrase = Redacted.make("correct horse battery staple")

describe("RecoveryKit", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.effect("zeroes the derived key once it has been used", () =>
    Effect.gen(function*() {
      const deriveBits = vi.spyOn(crypto.subtle, "deriveBits")
      const tampered = new Uint8Array(kitMagic.length + 28 + 32)
      tampered.set(kitMagic)

      const prepared = yield* prepareKit(passphrase)
      yield* decryptKit(tampered, passphrase).pipe(expectFailure({ _tag: "RecoveryKitError", reason: "Invalid" }))
      const derived = yield* Effect.promise(() => Promise.all(deriveBits.mock.results.map((result) => result.value)))

      assert.match(prepared.key, /^[a-f0-9]{64}$/)
      assert.strictEqual(derived.length, 2)
      assert.isTrue(derived.every((bits) => new Uint8Array(bits).every((byte) => byte === 0)))
    }))
})
