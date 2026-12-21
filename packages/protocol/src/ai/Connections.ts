/**
 * Wire contracts for provider keys: sealed secrets, owner-visible key metadata and one-step model setup.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { profile, providers } from "./Profiles.ts"

/**
 * Provider secrets are written once and returned as vault references.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const secret = Schema.Struct({
  provider: providers,
  key: Schema.Redacted(Schema.NonEmptyString.check(Schema.isMaxLength(4096)))
})

/**
 * Provider key metadata visible to the owner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const connection = Schema.Struct({
  id: Uuid,
  provider: providers,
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
export const newConnection = Schema.Struct({
  ...secret.fields,
  name: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(80))
})

/**
 * Rotate a key or change its availability.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const changeConnection = Schema.Union([secret, Schema.Struct({ provider: providers, enabled: Schema.Boolean })])

/**
 * A single vault write can bind multiple roles without returning key material.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const modelSetup = Schema.Struct({
  secret,
  profiles: Schema.Array(profile).check(Schema.isMinLength(1), Schema.isMaxLength(2))
})
