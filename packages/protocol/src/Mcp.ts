/**
 * Owner-managed scoped client registration and activity contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BindingId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { BindingGrant } from "./Agents.ts"

const native = Schema.Literals(["read", "write"])

const scope = Schema.Struct({
  revision: Schema.optionalKey(Schema.Int),
  app: Schema.NonEmptyString.check(Schema.isMaxLength(63)),
  native: Schema.optionalKey(native),
  content: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(192))),
  tools: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(250))),
  resources: Schema.Boolean,
  prompts: Schema.Boolean
})

/**
 * Most apps and operations one MCP client consent may grant.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const consentLimits = { apps: 50, operations: 250 } as const

const policies = Schema.Array(scope).check(Schema.isMinLength(1), Schema.isMaxLength(consentLimits.apps))

const id = Uuid

/**
 * The owner approves a pending authorization request and chooses whether it can renew.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const McpRegistration = Schema.Struct({
  request: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/)),
  ongoing: Schema.Boolean,
  scopes: policies,
  discovery: Schema.Literals(["direct", "dynamic"]),
  grants: Schema.Array(Schema.Struct({ ...BindingGrant.fields, app: scope.fields.app })).check(
    Schema.isMaxLength(consentLimits.operations)
  )
})

/**
 * Display fields deliberately exclude the token and its digest.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Client = Schema.Struct({
  id,
  name: Schema.String,
  clientId: Schema.String,
  lastUsed: Schema.NullOr(Schema.Int),
  scopes: policies,
  discovery: McpRegistration.fields.discovery,
  audience: Schema.String,

  created: Schema.Int,
  expires: Schema.Int,
  revoked: Schema.Boolean
})

/**
 * A session is addressed through a separate management ID.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Session = Schema.Struct({
  id,
  client: id,
  started: Schema.Int,
  expires: Schema.Int,
  closed: Schema.Boolean
})

/**
 * Activity entries expose trace references and decisions without request content.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Activity = Schema.Struct({
  id,
  client: id,
  started: Schema.Int,
  binding: Schema.NullOr(BindingId),
  operation: Schema.String,
  trace: Schema.String,
  state: Schema.String
})
