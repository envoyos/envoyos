/**
 * Server-to-server exchange bound to a single registered HTTPS origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { displayName, Manifest } from "./Application.ts"
import { Availability, capability } from "./Capability.ts"
import { applicationId, InstallationId, Uuid } from "./Identifiers.ts"
import { Session } from "./Session.ts"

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
  Schema.TaggedStruct("Session", { ...request, token }),
  Schema.TaggedStruct("Data", {
    ...request,
    token: Schema.Union([
      token,
      Schema.Struct({ backend: Uuid, release: Schema.String })
    ]),
    operation: capability,
    resource: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
    payload: Schema.Json
  }),
  Schema.TaggedStruct("Check", {
    ...request,
    token,
    operation: capability,
    resource: Schema.NonEmptyString.check(Schema.isMaxLength(512))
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
    id: binding.installation,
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
  Schema.TaggedStruct("Session", { ...binding, ...BrowserSession.fields }),
  Schema.TaggedStruct("Check", {
    ...binding,
    decision: Schema.Literals(["allow", "deny", "approval", "limit"]),
    reason: Schema.String,
    source: Schema.String
  })
])
