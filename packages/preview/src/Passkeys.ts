/**
 * A software platform authenticator for previews. It answers WebAuthn ceremonies in their JSON form, the shape
 * `PublicKeyCredential.parseCreationOptionsFromJSON` reads and `credential.toJSON()` writes: a P-256 key per
 * credential, a "none" attestation with an ES256 COSE key, authenticator data flagged user present and verified, a
 * signature counter, and ES256 signatures over `authenticatorData || sha256(clientDataJSON)`. A server's own
 * verification checks every byte.
 *
 * It never touches `navigator.credentials`. An app hands it to the seam its ceremonies already go through, such as
 * Home's `credentialsAtom`. The panel's passkey mode decides each prompt's outcome.
 * @stability unstable
 * @since 0.0.1
 */
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as SubscriptionRef from "effect/SubscriptionRef"

import * as Cbor from "./internal/cbor.ts"
import { derToRaw, rawToDer } from "./internal/signature.ts"
import type * as Settings from "./Settings.ts"
import { storagePrefix, Store } from "./Store.ts"

/**
 * A ceremony the authenticator refused, by the `DOMException` name a browser would throw: `NotAllowedError` for a
 * dismissed prompt or no matching passkey, `NotSupportedError` for a browser without passkeys, `InvalidStateError`
 * for a passkey this device cannot use and `UnknownError` for anything else.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PasskeyError extends Schema.TaggedError<PasskeyError>("@envoyos/preview/Passkeys/PasskeyError")(
  "PasskeyError",
  {
    name: Schema.Literals(["NotAllowedError", "NotSupportedError", "InvalidStateError", "UnknownError"]),
    message: Schema.String
  }
) {}

/**
 * One credential the authenticator made. Private keys are JWKs in the clear: this is preview only.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SoftCredential = Schema.Struct({
  id: Schema.String,
  privateKey: Schema.Record(Schema.String, Schema.Json),
  publicKey: Schema.String,
  rpId: Schema.String,
  userHandle: Schema.String,
  userName: Schema.String,
  counter: Schema.Number,
  createdAt: Schema.Number
})

/**
 * One credential the authenticator made.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SoftCredential = typeof SoftCredential.Type

/**
 * A registration in WebAuthn JSON, every binary field base64url.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Registration {
  readonly id: string
  readonly rawId: string
  readonly type: "public-key"
  readonly authenticatorAttachment: "platform"
  readonly clientExtensionResults: {}
  readonly response: {
    readonly clientDataJSON: string
    readonly attestationObject: string
    readonly authenticatorData: string
    readonly transports: ReadonlyArray<string>
    readonly publicKey: string
    readonly publicKeyAlgorithm: number
  }
}

/**
 * An assertion in WebAuthn JSON, every binary field base64url.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Assertion {
  readonly id: string
  readonly rawId: string
  readonly type: "public-key"
  readonly authenticatorAttachment: "platform"
  readonly clientExtensionResults: {}
  readonly response: {
    readonly clientDataJSON: string
    readonly authenticatorData: string
    readonly signature: string
    readonly userHandle: string
  }
}

/**
 * The authenticator. `create` and `get` take the options JSON a server's `begin` returns. `credentials` lists what it
 * holds, newest last.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shape {
  readonly create: (options: PublicKeyCredentialCreationOptionsJSON) => Effect.Effect<Registration, PasskeyError>
  readonly get: (options: PublicKeyCredentialRequestOptionsJSON) => Effect.Effect<Assertion, PasskeyError>
  readonly credentials: Effect.Effect<ReadonlyArray<SoftCredential>>
}

/**
 * The tab's software authenticator.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Passkeys extends Context.Service<Passkeys, Shape>()("@envoyos/preview/Passkeys") {}

const userPresent = 0x01
const userVerified = 0x04
const attested = 0x40
const es256 = -7
const curve = { name: "ECDSA", namedCurve: "P-256" } as const

const refusals: Readonly<Record<Exclude<Settings.PasskeyMode, "approve">, PasskeyError>> = {
  cancel: new PasskeyError({ name: "NotAllowedError", message: "The passkey prompt was dismissed." }),
  unsupported: new PasskeyError({ name: "NotSupportedError", message: "This browser can't use passkeys." }),
  wrongDevice: new PasskeyError({ name: "InvalidStateError", message: "This passkey can't be used on this device." }),
  fails: new PasskeyError({ name: "UnknownError", message: "The passkey prompt failed." })
}

const crypto = <A>(evaluate: () => Promise<A>) =>
  Effect.tryPromise({
    try: evaluate,
    catch: () => new PasskeyError({ name: "UnknownError", message: "The authenticator could not sign." })
  })

const bytes = (text: string) =>
  Result.getOrElse(Base64Url.decode(text), () => new Uint8Array()) as Uint8Array<ArrayBuffer>

const utf8 = (text: string) => new TextEncoder().encode(text)

const sha256 = (data: Uint8Array) =>
  crypto(() => globalThis.crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>)).pipe(
    Effect.map((digest) => new Uint8Array(digest))
  )

const counterBytes = (value: number) => [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]

/**
 * Options for `layer`. `origin` goes into `clientDataJSON`, and its host is the default relying party. `delay` is how
 * long a prompt seems to take before it answers (600 ms by default).
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Options {
  readonly origin: string
  readonly delay?: Duration.Input | undefined
}

/**
 * Build the authenticator. Credentials persist with the store, so a passkey made before a reload still signs after
 * it. Each prompt reads the panel's passkey mode when it starts.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = (options: Options): Layer.Layer<Passkeys, never, Store | KeyValueStore.KeyValueStore> =>
  Layer.effect(
    Passkeys,
    Effect.gen(function*() {
      const store = yield* Store
      const storage = KeyValueStore.prefix(yield* KeyValueStore.KeyValueStore, storagePrefix(store.app))
      const keyring = KeyValueStore.toSchemaStore(storage, Schema.Array(SoftCredential))
      const defaultRpId = new URL(options.origin).hostname
      const delay = options.delay ?? Duration.millis(600)

      const list = keyring.get("passkeys").pipe(
        Effect.map(Option.getOrElse((): ReadonlyArray<SoftCredential> => [])),
        Effect.catch((error) => Effect.as(Effect.logWarning("Preview could not read its passkeys", error), []))
      )

      const save = (credentials: ReadonlyArray<SoftCredential>) =>
        keyring.set("passkeys", credentials).pipe(
          Effect.catch((error) => Effect.logWarning("Preview could not save its passkeys", error))
        )

      const prompt = Effect.gen(function*() {
        yield* Effect.sleep(delay)

        const { passkeys } = yield* SubscriptionRef.get(store.settings)
        if (passkeys !== "approve") return yield* Effect.fail(refusals[passkeys])
      })

      const clientData = (type: "webauthn.create" | "webauthn.get", challenge: string) =>
        utf8(JSON.stringify({ type, challenge, origin: options.origin, crossOrigin: false }))

      const create = Effect.fnUntraced(function*(request: PublicKeyCredentialCreationOptionsJSON) {
        yield* prompt

        const rpId = request.rp.id ?? defaultRpId
        if (!request.pubKeyCredParams.some((param) => param.alg === es256)) {
          return yield* new PasskeyError({ name: "NotSupportedError", message: "This authenticator signs with ES256." })
        }

        const held = yield* list
        const excluded = new Set((request.excludeCredentials ?? []).map((descriptor) => descriptor.id))
        if (held.some((credential) => credential.rpId === rpId && excluded.has(credential.id))) {
          return yield* new PasskeyError({ name: "InvalidStateError", message: "This passkey is already registered." })
        }

        const keys = yield* crypto(() => globalThis.crypto.subtle.generateKey(curve, true, ["sign", "verify"]))
        const privateKey = yield* crypto(() => globalThis.crypto.subtle.exportKey("jwk", keys.privateKey))
        const spki = new Uint8Array(yield* crypto(() => globalThis.crypto.subtle.exportKey("spki", keys.publicKey)))
        const credentialId = globalThis.crypto.getRandomValues(new Uint8Array(16))

        const coseKey = Cbor.encode(
          new Map<number, number | Uint8Array>([
            [1, 2],
            [3, es256],
            [-1, 1],
            [-2, bytes(privateKey.x!)],
            [-3, bytes(privateKey.y!)]
          ])
        )
        const authenticatorData = Cbor.concat([
          yield* sha256(utf8(rpId)),
          [userPresent | userVerified | attested],
          counterBytes(0),
          new Uint8Array(16),
          [0, credentialId.length],
          credentialId,
          coseKey
        ])
        const attestationObject = Cbor.encode(
          new Map<Cbor.CborValue, Cbor.CborValue>([
            ["fmt", "none"],
            ["attStmt", new Map()],
            ["authData", authenticatorData]
          ])
        )

        const credential: SoftCredential = {
          id: Base64Url.encode(credentialId),
          privateKey: privateKey as Record<string, Schema.Json>,
          publicKey: Base64Url.encode(spki),
          rpId,
          userHandle: request.user.id,
          userName: request.user.name,
          counter: 0,
          createdAt: store.now + held.length
        }
        yield* save([...held, credential])

        return {
          id: credential.id,
          rawId: credential.id,
          type: "public-key",
          authenticatorAttachment: "platform",
          clientExtensionResults: {},
          response: {
            clientDataJSON: Base64Url.encode(clientData("webauthn.create", request.challenge)),
            attestationObject: Base64Url.encode(attestationObject),
            authenticatorData: Base64Url.encode(authenticatorData),
            transports: ["internal"],
            publicKey: credential.publicKey,
            publicKeyAlgorithm: es256
          }
        } satisfies Registration
      })

      const get = Effect.fnUntraced(function*(request: PublicKeyCredentialRequestOptionsJSON) {
        yield* prompt

        const rpId = request.rpId ?? defaultRpId
        const allowed = new Set((request.allowCredentials ?? []).map((descriptor) => descriptor.id))
        const held = yield* list
        const chosen = held.findLast((credential) =>
          credential.rpId === rpId && (allowed.size === 0 || allowed.has(credential.id))
        )
        if (!chosen) {
          return yield* new PasskeyError({
            name: "NotAllowedError",
            message: "No preview passkey matches this request."
          })
        }

        const counter = chosen.counter + 1
        const authenticatorData = Cbor.concat([
          yield* sha256(utf8(rpId)),
          [userPresent | userVerified],
          counterBytes(counter)
        ])
        const clientDataJSON = clientData("webauthn.get", request.challenge)
        const key = yield* crypto(() =>
          globalThis.crypto.subtle.importKey("jwk", chosen.privateKey as JsonWebKey, curve, false, ["sign"])
        )
        const signed = Cbor.concat([authenticatorData, yield* sha256(clientDataJSON)])
        const raw = yield* crypto(() =>
          globalThis.crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, signed as Uint8Array<ArrayBuffer>)
        )
        yield* save(held.map((credential) => credential.id === chosen.id ? { ...chosen, counter } : credential))

        return {
          id: chosen.id,
          rawId: chosen.id,
          type: "public-key",
          authenticatorAttachment: "platform",
          clientExtensionResults: {},
          response: {
            clientDataJSON: Base64Url.encode(clientDataJSON),
            authenticatorData: Base64Url.encode(authenticatorData),
            signature: Base64Url.encode(rawToDer(new Uint8Array(raw))),
            userHandle: chosen.userHandle
          }
        } satisfies Assertion
      })

      return Passkeys.of({ create, get, credentials: list })
    })
  )

/**
 * Check an assertion the way a relying party does: `clientDataJSON` names a `webauthn.get` for `challenge` from
 * `origin`, the authenticator data starts with `rpId`'s hash and flags the user present, and the signature verifies
 * under the registration's SPKI `publicKey`. A preview server can call this to refuse a passkey it did not register.
 * @stability unstable
 * @category verification
 * @since 0.0.1
 */
export const verify = Effect.fnUntraced(function*(options: {
  readonly publicKey: string
  readonly assertion: Assertion
  readonly challenge: string
  readonly origin: string
  readonly rpId: string
}) {
  const { response } = options.assertion
  const clientDataJSON = bytes(response.clientDataJSON)
  const authenticatorData = bytes(response.authenticatorData)
  const clientData = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Schema.Struct({ type: Schema.String, challenge: Schema.String, origin: Schema.String }))
  )(new TextDecoder().decode(clientDataJSON)).pipe(Effect.option)

  if (
    Option.isNone(clientData) || clientData.value.type !== "webauthn.get" ||
    clientData.value.challenge !== options.challenge || clientData.value.origin !== options.origin
  ) return false

  const rpHash = yield* sha256(utf8(options.rpId))
  const present = (authenticatorData[32]! & userPresent) !== 0
  if (!present || rpHash.some((byte, index) => authenticatorData[index] !== byte)) return false

  const key = yield* crypto(() =>
    globalThis.crypto.subtle.importKey("spki", bytes(options.publicKey), curve, false, ["verify"])
  )
  const signed = Cbor.concat([authenticatorData, yield* sha256(clientDataJSON)])

  return yield* crypto(() =>
    globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      derToRaw(bytes(response.signature)) as Uint8Array<ArrayBuffer>,
      signed as Uint8Array<ArrayBuffer>
    )
  )
}, Effect.orElseSucceed(() => false))
