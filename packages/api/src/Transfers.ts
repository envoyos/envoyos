/**
 * Browser-safe multipart transfer schemas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Transfer } from "@envoyos/sdk/Storage"
import { Schema } from "effect"

/**
 * Schema for a resumable reservation with one-based part numbers and byte sizes. The SDK owns the shape.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const uploadAttempt = Transfer

/**
 * Schema for a short-lived object URL that must stay out of logs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const signedLink = Schema.Struct({ url: Schema.String })
