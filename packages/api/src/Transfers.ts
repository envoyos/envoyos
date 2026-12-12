/**
 * Browser-safe multipart transfer schemas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema as S } from "effect"
import { uuid } from "./Contract.ts"

/**
 * Schema for a resumable reservation with one-based part numbers and byte sizes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const uploadAttempt = S.Struct({
  id: uuid,
  objectId: uuid,
  bytes: S.Int,
  sha256: S.String,
  partSize: S.Int.check(S.isGreaterThan(0)),
  received: S.Array(S.Int),
  expiresAt: S.Int,
  state: S.String
})

/**
 * Schema for a short-lived object URL that must stay out of logs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const signedLink = S.Struct({ url: S.String })
