/**
 * People on X as tide reads them from X's web app: profile, counts, and how they stand towards the account that saw
 * them.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { XPostId, XUserId } from "../Ids.ts"

/**
 * The organisation X shows a small badge for beside a person's name (its `affiliates_highlighted_label`): its name,
 * its badge image (X's URL) and its profile.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XAffiliate = Schema.Struct({
  label: Schema.String,
  imageUrl: Schema.NullOr(Schema.String),
  url: Schema.NullOr(Schema.String)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XAffiliate = typeof XAffiliate.Type

/**
 * A person on X, from the latest capture that showed their profile. Avatar and banner are X's URLs, shown from X.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class XUser extends Schema.Class<XUser>("@envoyos/uikit/examples/domain/x/XUser/XUser")({
  id: XUserId,
  handle: Schema.String,
  name: Schema.String,
  bio: Schema.NullOr(Schema.String),
  location: Schema.NullOr(Schema.String),
  /** The website as the person wrote it (expanded from X's short link). */
  website: Schema.NullOr(Schema.String),
  avatarUrl: Schema.NullOr(Schema.String),
  bannerUrl: Schema.NullOr(Schema.String),
  /** X Premium's check. */
  verified: Schema.Boolean,
  /** `Business` or `Government` for those checks; `null` otherwise. */
  verifiedType: Schema.NullOr(Schema.String),
  /**
   * The organisation badge beside the name, when X shows one. Profiles kept before it was read have no key, so it
   * decodes as `null`, and a value made without it is `null` too.
   */
  affiliate: Schema.NullOr(XAffiliate).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  protected: Schema.Boolean,
  joinedAt: Schema.NullOr(Schema.DateTimeUtc),
  followers: Schema.Int,
  following: Schema.Int,
  posts: Schema.Int,
  likes: Schema.NullOr(Schema.Int),
  pinnedPostIds: Schema.Array(XPostId)
}) {}

/**
 * How a person stands towards the account that saw them: whether the account follows them, and they the account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XRelationship = Schema.Struct({ following: Schema.Boolean, followedBy: Schema.Boolean })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XRelationship = typeof XRelationship.Type

/**
 * What X's "About this account" says: where the account is based, where it signed up, how often its handle changed and
 * when last, and since when it's verified.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XAbout = Schema.Struct({
  basedIn: Schema.NullOr(Schema.String),
  source: Schema.NullOr(Schema.String),
  handleChanges: Schema.NullOr(Schema.Int),
  lastHandleChange: Schema.NullOr(Schema.DateTimeUtc),
  verifiedSince: Schema.NullOr(Schema.DateTimeUtc)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XAbout = typeof XAbout.Type
