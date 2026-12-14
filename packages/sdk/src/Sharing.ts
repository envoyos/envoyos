/**
 * Owner grants for individually published object versions.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Grants pin a version unless the owner opts into following replacements.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Grant = Schema.Struct({
  expiresAt: Schema.Int,
  limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1_000_000 }))),
  passphrase: Schema.optionalKey(Schema.String.check(Schema.isBetweenLength(8, 256))),
  guestId: Schema.optionalKey(Schema.String.check(Schema.isUUID())),
  live: Schema.optionalKey(Schema.Boolean),
  actions: Schema.optionalKey(Schema.NonEmptyArray(Schema.Literals(["preview", "download"])))
})

/**
 * Use the token only in the Share host's URL fragment.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Link = Schema.Struct({ id: Schema.String.check(Schema.isUUID()), token: Schema.NonEmptyString })
