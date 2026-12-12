/**
 * Images tide keeps itself, in a private bucket under the user's prefix: copies of the user's own posts' images (so
 * their results keep them when X deletes a post), and later images drafted for suggestions.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * A short-lived link to a stored image: anyone holding it may download it until `expiresAt`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class MediaLink extends Schema.Class<MediaLink>("@envoyos/tide-domain/media/StoredMedia/MediaLink")({
  url: Schema.String,
  expiresAt: Schema.DateTimeUtc
}) {}

/**
 * What a user keeps in tide's storage against their limit: in all, and split into draft images and copies of their
 * own posts' images.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class StorageUsage extends Schema.Class<StorageUsage>("@envoyos/tide-domain/media/StoredMedia/StorageUsage")({
  usedBytes: Schema.Int,
  limitBytes: Schema.Int,
  drafts: Schema.Struct({ count: Schema.Int, bytes: Schema.Int }),
  posts: Schema.Struct({ count: Schema.Int, bytes: Schema.Int })
}) {}
