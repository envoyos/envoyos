import { assert, describe, it } from "@effect/vitest"
import * as ProofKey from "@envoyos/applications/ProofKey"
import { secretHex } from "@envoyos/crypto/Random"
import { Credentials } from "@envoyos/identity/Credentials"
import { ConfigProvider, Effect, FileSystem, Layer, Redacted } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

const ring = (current: string, keys: Record<string, string>) =>
  Credentials.layer.pipe(Layer.provide([
    FetchHttpClient.layer,
    ConfigProvider.layer(ConfigProvider.fromUnknown({ VAULT_FILE: "test" })),
    FileSystem.layerNoop({ readFileString: () => Effect.succeed(JSON.stringify({ current, keys })) })
  ]))

describe("ProofKey", () => {
  it.effect("keeps the key sealed to its installation, and opens it after the vault rotates", () =>
    Effect.gen(function*() {
      const id = randomUUID()
      const key = ProofKey.derive(Redacted.make("c".repeat(43)))
      const first = secretHex()

      const stored = yield* ProofKey.seal(id, key).pipe(Effect.provide(ring("v1", { v1: first })))

      assert.isTrue(stored.startsWith("v1."))
      assert.notInclude(stored, Redacted.value(key))

      const rotated = ring("v2", { v1: first, v2: secretHex() })
      assert.strictEqual(
        yield* ProofKey.open({ id, proofKey: stored }).pipe(Effect.provide(rotated)),
        Redacted.value(key)
      )

      const moved = yield* ProofKey.open({ id: randomUUID(), proofKey: stored }).pipe(
        Effect.provide(rotated),
        Effect.flip
      )
      assert.strictEqual(moved._tag, "VaultError")
    }))
})
