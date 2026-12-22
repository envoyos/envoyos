/**
 * Tests opening, reading and confirming Console recovery kits.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { confirmKit, prepareKit } from "@envoyos/protocol/RecoveryKit"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem, Path, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { openKit, protectKit, readKit } from "../src/BrowserKit.ts"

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
    yield* openKit(next, password).pipe(expectFailure({ _tag: "RecoveryRefused", reason: "Mismatch" }))

    next[next.length - 1] ^= 1
    yield* confirmKit(next, replacement).pipe(expectFailure({ _tag: "RecoveryKitError", reason: "Invalid" }))
  }))

it.effect("reads a saved Console kit and refuses an empty file or a wrong passphrase", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "browser-kit-" })
    const password = Redacted.make(randomUUID())
    const raw = Buffer.from(randomUUID())
    const kit = path.join(directory, "kit.bin")
    const empty = path.join(directory, "empty.bin")

    yield* fs.writeFile(kit, protectKit(raw, yield* prepareKit(password)))
    yield* fs.writeFile(empty, new Uint8Array())

    assert.deepStrictEqual(yield* readKit(kit, password), raw)
    yield* readKit(kit, Redacted.make(randomUUID())).pipe(
      expectFailure({ _tag: "RecoveryRefused", reason: "Mismatch" })
    )
    yield* readKit(empty, password).pipe(expectFailure({ _tag: "HostStateInvalid", file: empty }))
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
