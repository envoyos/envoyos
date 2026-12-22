/**
 * Simulated passkey ceremonies produce WebCrypto-valid signatures and refuse what they should.
 */
import { assert, it } from "@effect/vitest"
import { Effect, Layer, Result } from "effect"
import { Base64Url } from "effect/encoding"
import { KeyValueStore } from "effect/persistence"

import { derToRaw } from "../src/internal/signature.ts"
import * as Passkeys from "../src/Passkeys.ts"
import type * as Settings from "../src/Settings.ts"
import * as Store from "../src/Store.ts"

const origin = "http://localhost:5173"

const tab = Passkeys.layer({ origin, delay: 0 }).pipe(
  Layer.provideMerge(
    Store.layer({ app: "example", scenario: "typical", world: () => ({}), actions: [], session: "owner", now: 0 })
  ),
  Layer.provide(KeyValueStore.layerMemory)
)

const creation: PublicKeyCredentialCreationOptionsJSON = {
  rp: { name: "EnvoyOS", id: "localhost" },
  user: { id: Base64Url.encode("owner-1"), name: "owner", displayName: "Owner" },
  challenge: Base64Url.encode("register-challenge"),
  pubKeyCredParams: [{ type: "public-key", alg: -7 }]
}

const request = (allow?: ReadonlyArray<string>): PublicKeyCredentialRequestOptionsJSON => ({
  rpId: "localhost",
  challenge: Base64Url.encode("sign-in-challenge"),
  ...allow ? { allowCredentials: allow.map((id) => ({ type: "public-key", id })) } : {}
})

const bytes = (text: string) => Result.getOrThrow(Base64Url.decode(text)) as Uint8Array<ArrayBuffer>

const passkeyMode = (mode: Settings.PasskeyMode) => Store.configure((current) => ({ ...current, passkeys: mode }))

it.effect("signs an assertion that WebCrypto verifies under the registered key", () =>
  Effect.gen(function*() {
    const passkeys = yield* Passkeys.Passkeys

    const registration = yield* passkeys.create(creation)
    const assertion = yield* passkeys.get(request([registration.id]))

    const response = assertion.response
    const authenticatorData = bytes(response.authenticatorData)
    const clientData = JSON.parse(new TextDecoder().decode(bytes(response.clientDataJSON)))
    const key = yield* Effect.promise(() =>
      crypto.subtle.importKey(
        "spki",
        bytes(registration.response.publicKey),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        [
          "verify"
        ]
      )
    )
    const clientHash = new Uint8Array(
      yield* Effect.promise(() => crypto.subtle.digest("SHA-256", bytes(response.clientDataJSON)))
    )
    const verified = yield* Effect.promise(() =>
      crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        key,
        derToRaw(bytes(response.signature)) as Uint8Array<ArrayBuffer>,
        new Uint8Array([...authenticatorData, ...clientHash])
      )
    )

    assert.isTrue(verified)
    assert.deepStrictEqual(clientData, {
      type: "webauthn.get",
      challenge: request().challenge,
      origin,
      crossOrigin: false
    })
    assert.strictEqual(authenticatorData[36], 1)
    assert.strictEqual(response.userHandle, creation.user.id)
    assert.isTrue(
      yield* Passkeys.verify({
        publicKey: registration.response.publicKey,
        assertion,
        challenge: request().challenge,
        origin,
        rpId: "localhost"
      })
    )
    assert.isFalse(
      yield* Passkeys.verify({
        publicKey: registration.response.publicKey,
        assertion,
        challenge: Base64Url.encode("another-challenge"),
        origin,
        rpId: "localhost"
      })
    )
  }).pipe(Effect.provide(tab)))

it.effect("attests a none-format registration that carries the credential id", () =>
  Effect.gen(function*() {
    const passkeys = yield* Passkeys.Passkeys

    const registration = yield* passkeys.create(creation)
    const authenticatorData = bytes(registration.response.authenticatorData)
    const rpHash = new Uint8Array(
      yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode("localhost")))
    )

    assert.deepStrictEqual(Array.from(authenticatorData.slice(0, 32)), Array.from(rpHash))
    assert.strictEqual(authenticatorData[32], 0x45)
    assert.strictEqual(Base64Url.encode(authenticatorData.slice(55, 71)), registration.id)
    assert.strictEqual(registration.response.publicKeyAlgorithm, -7)
    assert.lengthOf(yield* passkeys.credentials, 1)
  }).pipe(Effect.provide(tab)))

for (
  const [mode, name] of [
    ["cancel", "NotAllowedError"],
    ["unsupported", "NotSupportedError"],
    ["wrongDevice", "InvalidStateError"],
    ["fails", "UnknownError"]
  ] as const
) {
  it.effect("refuses every ceremony with " + name + " in " + mode + " mode", () =>
    Effect.gen(function*() {
      const passkeys = yield* Passkeys.Passkeys
      const registration = yield* passkeys.create(creation)
      yield* passkeyMode(mode)

      const created = yield* Effect.flip(passkeys.create(creation))
      const signed = yield* Effect.flip(passkeys.get(request([registration.id])))

      assert.deepStrictEqual([created.name, signed.name], [name, name])
    }).pipe(Effect.provide(tab)))
}

it.effect("refuses a sign-in that names no passkey it holds", () =>
  Effect.gen(function*() {
    const passkeys = yield* Passkeys.Passkeys
    yield* passkeys.create(creation)

    const error = yield* Effect.flip(passkeys.get(request([Base64Url.encode("unknown")])))

    assert.strictEqual(error.name, "NotAllowedError")
  }).pipe(Effect.provide(tab)))
