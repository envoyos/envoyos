/**
 * WebAuthn ceremonies around `navigator.credentials`. The options and the credential stay WebAuthn JSON, which the
 * browser parses and the server verifies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Predicate, Schema } from "effect"
import { Atom } from "effect/reactivity"

/**
 * The person closed or timed out the browser's passkey prompt (`NotAllowedError` or `AbortError`).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CeremonyCancelled extends Schema.TaggedError<CeremonyCancelled>(
  "@envoyos/client/Passkeys/CeremonyCancelled"
)("CeremonyCancelled", {}) {}

/**
 * The browser returned no passkey, or could not read the server's WebAuthn options.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PasskeyRequired extends Schema.TaggedError<PasskeyRequired>(
  "@envoyos/client/Passkeys/PasskeyRequired"
)("PasskeyRequired", {}) {}

/**
 * Create or read a passkey for one challenge. Each function takes the WebAuthn options JSON from `begin` and
 * returns the credential JSON for `finish`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Credentials {
  readonly create: (options: Schema.Json) => Effect.Effect<Schema.Json, CeremonyCancelled | PasskeyRequired>
  readonly get: (options: Schema.Json) => Effect.Effect<Schema.Json, CeremonyCancelled | PasskeyRequired>
}

// The person dismissed the prompt, or it timed out. Every other rejection means the browser could not finish.
const refusal = (cause: unknown) =>
  Predicate.hasProperty(cause, "name") && (cause.name === "NotAllowedError" || cause.name === "AbortError")
    ? new CeremonyCancelled()
    : new PasskeyRequired()

const credentialJson = (credential: Credential | null) =>
  credential instanceof PublicKeyCredential
    ? Schema.decodeUnknownEffect(Schema.Json)(credential.toJSON()).pipe(Effect.mapError(() => new PasskeyRequired()))
    : Effect.fail(new PasskeyRequired())

/**
 * Whether WebAuthn JSON has the challenge that request options need. The browser parses the rest.
 *
 * @internal
 */
export const isRequestOptions = (options: unknown): options is PublicKeyCredentialRequestOptionsJSON =>
  Predicate.hasProperty(options, "challenge") && typeof options.challenge === "string"

/**
 * Whether WebAuthn JSON has the fields that make it creation options. The browser parses the rest and throws on a
 * malformed field, which fails the ceremony with `PasskeyRequired`.
 *
 * @internal
 */
export const isCreationOptions = (options: unknown): options is PublicKeyCredentialCreationOptionsJSON =>
  isRequestOptions(options) && Predicate.hasProperty(options, "user") && Predicate.hasProperty(options, "rp")

/**
 * Register a new passkey. A dismissed prompt fails with `CeremonyCancelled`, anything else the browser refuses with
 * `PasskeyRequired`.
 *
 * @stability unstable
 * @category ceremonies
 * @since 0.0.1
 */
export const createCredential = (options: Schema.Json) =>
  isCreationOptions(options)
    ? Effect.tryPromise({
      try: (signal) =>
        navigator.credentials.create({ signal, publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) }),
      catch: refusal
    }).pipe(Effect.flatMap(credentialJson))
    : Effect.fail(new PasskeyRequired())

/**
 * Sign a challenge with an existing passkey. A dismissed prompt fails with `CeremonyCancelled`, anything else the
 * browser refuses with `PasskeyRequired`.
 *
 * @stability unstable
 * @category ceremonies
 * @since 0.0.1
 */
export const getAssertion = (options: Schema.Json) =>
  isRequestOptions(options)
    ? Effect.tryPromise({
      try: (signal) =>
        navigator.credentials.get({ signal, publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) }),
      catch: refusal
    }).pipe(Effect.flatMap(credentialJson))
    : Effect.fail(new PasskeyRequired())

/**
 * The browser's own passkey prompt.
 *
 * @stability unstable
 * @category ceremonies
 * @since 0.0.1
 */
export const browserCredentials: Credentials = { create: createCredential, get: getAssertion }

/**
 * The passkey prompt the ceremonies use. A preview replaces the browser's prompt on its own registry.
 *
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const credentialsAtom = Atom.make<Credentials>(browserCredentials).pipe(Atom.keepAlive)

/**
 * Whether this browser can run the JSON ceremony. The installation may still turn passkeys off.
 *
 * @stability unstable
 * @category ceremonies
 * @since 0.0.1
 */
export const passkeysSupported = () =>
  typeof window.PublicKeyCredential?.parseCreationOptionsFromJSON === "function" &&
  typeof window.PublicKeyCredential?.parseRequestOptionsFromJSON === "function" &&
  typeof navigator.credentials?.create === "function" &&
  typeof navigator.credentials.get === "function"
