/**
 * Server-to-server exchange bound to a single registered HTTPS origin.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { displayName, Manifest } from "./Application.ts"
import { Availability, capability } from "./Capability.ts"
import { applicationId } from "./Identifiers.ts"
import { Session } from "./Session.ts"

const token = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/))
const binding = {
  installation: Schema.String.check(Schema.isUUID()),
  application: applicationId,
  issuer: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
  origin: Schema.NonEmptyString.check(Schema.isMaxLength(512))
}

/**
 * The app presents its credential separately in Authorization. Only the backend may send requests.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Exchange = Schema.Union([
  Schema.TaggedStruct("Discover", {
    ...binding,
    token,
    operation: capability,
    resource: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(512)))
  }),
  Schema.TaggedStruct("Begin", { ...binding, challenge: token }),
  Schema.TaggedStruct("Exchange", { ...binding, state: token, code: token, verifier: token }),
  Schema.TaggedStruct("Session", { ...binding, token }),
  Schema.TaggedStruct("Data", {
    ...binding,
    token: Schema.Union([
      token,
      Schema.Struct({ backend: Schema.String.check(Schema.isUUID()), release: Schema.String })
    ]),
    operation: capability,
    resource: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
    payload: Schema.Json
  }),
  Schema.TaggedStruct("Check", {
    ...binding,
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
 * The issuer echoes the installation and origin so the client can reject a response for another app.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Reply = Schema.Union([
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
