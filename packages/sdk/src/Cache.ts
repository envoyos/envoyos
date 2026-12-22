/**
 * Revision-bound cache identity.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { capability } from "./Capability.ts"
import { Pin } from "./Resource.ts"

/**
 * A variant identifies a representation, such as a thumbnail size.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const Key = Schema.Struct({
  resource: Pin,
  operation: capability,
  variant: Schema.NonEmptyString.check(Schema.isMaxLength(128))
})
