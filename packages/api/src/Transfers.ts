/**
 * Browser-safe multipart transfer schemas.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

export { Transfer } from "@envoyos/sdk/Storage"

/**
 * Schema for a short-lived object URL that must stay out of logs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SignedLink = Schema.Struct({ url: Schema.String })
