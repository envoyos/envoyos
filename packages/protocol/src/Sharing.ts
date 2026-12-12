/**
 * Browser-safe creation contract. The server checks authority and resource state separately.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const id = Schema.String.check(Schema.isUUID())
const action = Schema.Literals(["preview", "download", "upload"])
const passphrase = Schema.optional(Schema.String.check(Schema.isBetweenLength(8, 256)))

/**
 * Owner choices for a single expiring grant. Times use Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShareOptions = Schema.Struct({
  app: Schema.NonEmptyString,
  resourceId: id,
  resourceType: Schema.optional(Schema.Literals(["text", "file", "collection", "drop"])),
  maxBytes: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1099511627776 }))),
  maxFiles: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 }))),
  audience: Schema.Literals(["guest", "link", "public"]),
  guestId: Schema.optional(id),
  actions: Schema.NonEmptyArray(action).check(Schema.isMaxLength(3)),
  expiresAt: Schema.Int,
  limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1_000_000 }))),
  indexPublic: Schema.optional(Schema.Boolean),
  confirm: Schema.optional(Schema.Boolean),
  passphrase
})
