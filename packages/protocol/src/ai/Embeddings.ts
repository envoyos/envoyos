/**
 * Wire contracts for batched embedding calls and their vectors.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { TokenUsage } from "@envoyos/sdk/Intelligence"
import { Schema } from "effect"

import { modelName } from "../Identifiers.ts"
import { count, embeddingDimension, positive, privacy, providers } from "./Profiles.ts"

/**
 * One text to embed, before the gateway cuts it to the profile's context.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingInput = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(32768))

/**
 * One batched embedding call. The caller supplies a unique key for the whole batch, with no input content.
 * Each input longer than the profile's context, in UTF-8 bytes, is cut to that length before it is sent.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingRequest = Schema.Struct({
  key: Schema.NonEmptyString.check(Schema.isMaxLength(1000)),
  profile: modelName,
  revision: Schema.optionalKey(positive),
  privacy: Schema.optionalKey(privacy),
  maxCost: Schema.optionalKey(count),
  inputs: Schema.Array(embeddingInput).check(Schema.isMinLength(1), Schema.isMaxLength(128))
})

/**
 * One vector per input, in input order, each `dimension` long. `reserved` and `cost` are in microdollars, and a
 * null cost means the charge still needs reconciliation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingResult = Schema.Struct({
  id: Uuid,
  vectors: Schema.Array(Schema.Array(Schema.Finite)),
  dimension: embeddingDimension,
  profile: modelName,
  revision: positive,
  provider: providers,
  model: Schema.NonEmptyString,
  usage: Schema.optionalKey(TokenUsage),
  charge: Schema.Literals(["settled", "unresolved"]),
  reserved: count,
  cost: Schema.NullOr(count)
})
