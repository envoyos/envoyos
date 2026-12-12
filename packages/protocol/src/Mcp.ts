/**
 * Owner-managed scoped client registration and activity contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { grant } from "./Agents.ts"

const native = Schema.Literals(["read", "write"])

const id = Schema.String.check(Schema.isUUID())

/**
 * Client lifetime is in seconds. Grant changes require a new client token.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const registration = Schema.Struct({
  name: Schema.NonEmptyString.check(Schema.isMaxLength(100), Schema.isPattern(/\S/)),
  app: Schema.NonEmptyString.check(Schema.isMaxLength(63)),
  lifetime: Schema.Int.check(Schema.isBetween({ minimum: 60, maximum: 31536000 })),
  grants: Schema.Array(grant).check(Schema.isMaxLength(250)),
  native: Schema.optionalKey(native),
  resources: Schema.Boolean,
  prompts: Schema.Boolean
})

/**
 * Display fields deliberately exclude the token and its digest.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const client = Schema.Struct({
  id,
  name: registration.fields.name,
  app: registration.fields.app,
  audience: Schema.String,
  native: Schema.NullOr(native),
  resources: Schema.Boolean,
  prompts: Schema.Boolean,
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
export const session = Schema.Struct({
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
export const activity = Schema.Struct({
  id,
  client: id,
  started: Schema.Int,
  binding: Schema.NullOr(id),
  operation: Schema.String,
  trace: Schema.String,
  state: Schema.String
})
