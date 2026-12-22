/**
 * Wire contracts for provider keys: sealed secrets, owner-visible key metadata and one-step model setup.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { Profile, Provider } from "./Profiles.ts"

/**
 * Provider secrets are written once and returned as vault references.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Secret = Schema.Struct({
  provider: Provider,
  key: Schema.Redacted(Schema.NonEmptyString.check(Schema.isMaxLength(4096)))
})

/**
 * Provider key metadata visible to the owner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Connection = Schema.Struct({
  id: Uuid,
  provider: Provider,
  name: Schema.NonEmptyString,
  createdAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  rotatedAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  lastUsedAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  enabled: Schema.Boolean
})

/**
 * A unique display name for a new provider key.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const NewConnection = Schema.Struct({
  ...Secret.fields,
  name: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(80))
})

/**
 * Rotate a key or change its availability.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChangeConnection = Schema.Union([Secret, Schema.Struct({ provider: Provider, enabled: Schema.Boolean })])

/**
 * A single vault write can bind multiple roles without returning key material.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelSetup = Schema.Struct({
  secret: Secret,
  profiles: Schema.Array(Profile).check(Schema.isMinLength(1), Schema.isMaxLength(2))
})
