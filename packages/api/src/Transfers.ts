/**
 * Browser-safe multipart transfer schemas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { uuid } from "./Contract.ts"

/**
 * Schema for a resumable reservation with one-based part numbers and byte sizes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const uploadAttempt = Schema.Struct({
  id: uuid,
  objectId: uuid,
  bytes: Schema.Int,
  sha256: Schema.String,
  partSize: Schema.Int.check(Schema.isGreaterThan(0)),
  received: Schema.Array(Schema.Int),
  expiresAt: Schema.Int,
  state: Schema.String
})

/**
 * Schema for a short-lived object URL that must stay out of logs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const signedLink = Schema.Struct({ url: Schema.String })
