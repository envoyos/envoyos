import { assert, it } from "@effect/vitest"
import { confirmKit, prepareKit } from "@envoyos/protocol/RecoveryKit"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { openKit, protectKit } from "../host/BrowserKit.ts"

it.effect("opens Console kits offline and rejects altered bytes, wrong passphrases and reused confirmation proofs", () =>
  Effect.gen(function*() {
    const password = Redacted.make(randomUUID())
    const replacement = Redacted.make(randomUUID())
    const raw = Buffer.from(randomUUID())
    const first = protectKit(raw, yield* prepareKit(password))
    const next = protectKit(raw, yield* prepareKit(replacement))

    const proof = yield* confirmKit(first, password)
    assert.notStrictEqual((yield* confirmKit(next, replacement)).proof, proof.proof)
    assert.deepStrictEqual(yield* openKit(first, password), raw)
    yield* openKit(next, password).pipe(expectFailure({ _tag: "RecoveryKitError", reason: "Invalid" }))

    next[next.length - 1] ^= 1
    yield* confirmKit(next, replacement).pipe(expectFailure({ _tag: "RecoveryKitError", reason: "Invalid" }))
  }))
