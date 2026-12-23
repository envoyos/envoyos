/**
 * Server-to-server exchange bound to a single registered HTTPS origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { Availability, capability } from "./Capability.ts"
import { Verified } from "./Devices.ts"
import { applicationId, DeviceId, displayName, InstallationId, Uuid } from "./Identifiers.ts"
import { Manifest } from "./Manifest.ts"
import { Session } from "./Session.ts"
import { Measured } from "./Telemetry.ts"

const token = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/))
const binding = {
  installation: InstallationId,
  application: applicationId,
  issuer: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
  origin: Schema.NonEmptyString.check(Schema.isMaxLength(512))
}

/**
 * The installed protocol version this SDK speaks on the exchange and worker wires. A host reads `protocol` before
 * the rest of a request and answers `Unsupported` for any other version.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const protocol = 1 as const

/**
 * The protocol field every exchange and worker command carries.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Protocol = Schema.Struct({ protocol: Schema.Literal(protocol) })

/**
 * The host does not speak the request's protocol version. `supported` lists the versions it does.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Unsupported = Schema.TaggedStruct("Unsupported", { supported: Schema.NonEmptyArray(Schema.Int) })

const request = { ...binding, ...Protocol.fields }

/**
 * The app presents its credential separately in Authorization. Only the backend may send requests.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Exchange = Schema.Union([
  Schema.TaggedStruct("Discover", {
    ...request,
    token,
    operation: capability,
    resource: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(512)))
  }),
  Schema.TaggedStruct("Begin", { ...request, challenge: token }),
  Schema.TaggedStruct("Exchange", { ...request, state: token, code: token, verifier: token }),
  Schema.TaggedStruct("Authorize", { ...request, token }),
  // The issuer answers with an NDJSON stream of `Alive`, `Revoked` and `DeviceRevoked` frames until either side
  // closes it.
  Schema.TaggedStruct("Watch", request),
  // Checks a token that one of this app's paired devices presented. Only the app credential authorizes it, because
  // the device, not a browser session, is the caller.
  Schema.TaggedStruct("Verify", { ...request, token }),
  // Measurements describe the installation, not a browser user, so only the app credential authorizes them.
  Schema.TaggedStruct("Telemetry", { ...request, measurements: Schema.Array(Measured).check(Schema.isMaxLength(64)) }),
  Schema.TaggedStruct("Data", {
    ...request,
    token: Schema.Union([
      token,
      Schema.Struct({ backend: Uuid, release: Schema.String })
    ]),
    operation: capability,
    resource: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
    payload: Schema.Json
  })
])

/**
 * Public identity and presentation for the signed-in application shell.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BrowserSession = Schema.Struct({
  installation: binding.installation,
  ...Session.fields,
  grant: Schema.optionalKey(Schema.Struct({
    id: Uuid,
    workspace: Schema.NonEmptyString.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,47}$/)),
    actions: Schema.Array(capability),
    tester: Schema.Boolean,
    expires: Schema.Int,
    revision: Schema.Int
  })),
  revision: Schema.Int,
  name: displayName,
  icon: Manifest.fields.icon
})

/**
 * Domain separation for decision proofs. Document proofs use `documentTags` from `@envoyos/sdk/Sharing`.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const decisionDomain = "envoyos:decision:1:"

/**
 * Derivation of the key that signs Core-to-app proofs: decisions, document requests and reference requests. The key
 * is HMAC-SHA256 of this string keyed with the installation credential, in base64url. Core keeps it sealed under its
 * vault and stores only a digest of the credential, so neither the digest nor a database copy signs a proof.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const proofKeyDomain = "envoyos:proof-key:1"

/**
 * What one browser session may do in one installed app right now. `token` is the SHA-256 of the app token in base64url,
 * so the decision binds to one session without carrying it. `operations` lists every declared and granted operation
 * this actor may perform, sorted and unique. `ttl` is in milliseconds and counts from the moment the app receives the
 * decision, so clock skew cannot extend it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Decision = Schema.Struct({
  ...BrowserSession.fields,
  ...binding,
  token: Schema.String.check(Schema.isPattern(/^[\w-]{43}$/)),
  operations: Schema.Array(capability).check(Schema.isMaxLength(256)),
  issued: Schema.Int,
  ttl: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 15000 }))
})

/**
 * The issuer echoes the installation and origin so the client can reject a response for another app. `Unsupported`
 * carries no binding: the host could not read the request.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Reply = Schema.Union([
  Unsupported,
  Schema.TaggedStruct("Discover", { ...binding, availability: Availability }),
  Schema.TaggedStruct("Data", { ...binding, allowed: Schema.Boolean, value: Schema.Json }),
  Schema.TaggedStruct("Begin", { ...binding, state: token, home: Schema.NonEmptyString }),
  Schema.TaggedStruct("Exchange", { ...binding, token }),
  // `body` is the exact JSON of a `Decision`. `proof` is HMAC-SHA256 over `decisionDomain + body`, keyed with the
  // proof key (`proofKeyDomain`). Both sides use the string as sent, so neither canonicalizes JSON.
  Schema.TaggedStruct("Authorize", {
    ...binding,
    body: Schema.String.check(Schema.isMaxLength(65536)),
    proof: Schema.String.check(Schema.isPattern(/^[\w-]{43}$/))
  }),
  // Watch frames. Each revocation for the installation raises `generation`. Frames are unsigned: a forged `Revoked`
  // only causes another `Authorize`, and a suppressed one only delays revocation to the decision TTL.
  Schema.TaggedStruct("Revoked", { ...binding, generation: Schema.Int }),
  Schema.TaggedStruct("Alive", { ...binding, generation: Schema.Int }),
  // The token of this app's paired `device` stopped working: the owner revoked or rotated it. Drop cached answers.
  Schema.TaggedStruct("DeviceRevoked", { ...binding, device: DeviceId }),
  Schema.TaggedStruct("Verify", { ...binding, ...Verified.fields }),
  // `accepted` counts the measurements inside the issuer's rate window.
  Schema.TaggedStruct("Telemetry", { ...binding, accepted: Schema.Int })
])
