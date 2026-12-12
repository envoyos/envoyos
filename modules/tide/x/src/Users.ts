/**
 * X's `User` objects read into `XUser`, with how each stands towards the account that saw them.
 *
 * @since 0.0.1
 */
import { XRelationship, XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import type { RawUser } from "./Raw.ts"

/**
 * A person read from a response, and how they stand towards the account that saw them, when X said.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ParsedUser {
  readonly user: XUser
  readonly relationship: XRelationship | null
  /**
   * What the response didn't hold of the profile (a slim copy: a notification's actor, an analytics page's account),
   * set to nothing or 0 in `user`: a sighting keeps what was known of these before.
   */
  readonly unknown?: ReadonlyArray<keyof XUser> | undefined
}

/**
 * X's `created_at` ("Wed Dec 09 10:00:00 +0000 2026") as a `DateTime.Utc`, or `null` when it isn't one.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const xDate = (text: string | undefined): DateTime.Utc | null =>
  text === undefined ? null : Option.getOrNull(DateTime.make(new Date(text)).pipe(Option.map(DateTime.toUtc)))

const nonEmpty = (text: string | undefined): string | null => text === undefined || text === "" ? null : text

type RawAffiliate = NonNullable<NonNullable<RawUser["affiliates_highlighted_label"]>["label"]>

// X sends `{}` for no affiliation, and its own twitter.com links for the organisation's profile.
const affiliateOf = (label: RawAffiliate | undefined) => {
  const name = nonEmpty(label?.description)
  if (label === undefined || name === null) return null
  return {
    label: name,
    imageUrl: nonEmpty(label.badge?.url),
    url: nonEmpty(label.url?.url)?.replace(/^https:\/\/twitter\.com\//, "https://x.com/") ?? null
  }
}

// Checked against the class's fields (the value is plain), then made an `XUser` without checking it again.
const validUser = Schema.decodeUnknownResult(Schema.toType(Schema.Struct(XUser.fields)))
const validRelationship = Schema.decodeUnknownResult(XRelationship)

/**
 * The person in `raw`; `undefined` for a reference without a profile (no handle). Fails with X's issue when what it
 * holds isn't a person tide can read.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const parseUser = (raw: RawUser): Result.Result<ParsedUser | undefined, string> => {
  const legacy = raw.legacy
  const handle = raw.core?.screen_name ?? legacy?.screen_name
  if (handle === undefined) return Result.succeed(undefined)

  const user = validUser({
    id: raw.rest_id,
    handle,
    name: raw.core?.name ?? legacy?.name ?? handle,
    bio: nonEmpty(raw.profile_bio?.description ?? legacy?.description),
    location: nonEmpty(raw.location?.location ?? legacy?.location),
    website: raw.profile_bio?.entities?.url?.urls?.[0]?.expanded_url ??
      legacy?.entities?.url?.urls?.[0]?.expanded_url ??
      null,
    avatarUrl: nonEmpty(raw.avatar?.image_url ?? legacy?.profile_image_url_https),
    bannerUrl: nonEmpty(raw.banner?.image_url ?? legacy?.profile_banner_url),
    verified: raw.verification?.is_blue_verified ?? raw.is_blue_verified ?? false,
    verifiedType: raw.verification?.verified_type ?? legacy?.verified_type ?? null,
    affiliate: affiliateOf(
      raw.identity_profile_labels_highlighted_label?.label ?? raw.affiliates_highlighted_label?.label
    ),
    protected: raw.privacy?.protected ?? legacy?.protected ?? false,
    joinedAt: raw.core?.created_at_ms === undefined
      ? xDate(raw.core?.created_at ?? legacy?.created_at)
      : DateTime.makeUnsafe(raw.core.created_at_ms),
    followers: raw.relationship_counts?.followers ?? legacy?.followers_count ?? 0,
    following: raw.relationship_counts?.following ?? legacy?.friends_count ?? 0,
    posts: raw.tweet_counts?.tweets ?? legacy?.statuses_count ?? 0,
    likes: raw.action_counts?.favorites_count ?? legacy?.favourites_count ?? null,
    pinnedPostIds: raw.pinned_items?.tweet_ids_str ?? legacy?.pinned_tweet_ids_str ?? []
  })
  if (Result.isFailure(user)) return Result.fail(user.failure.message)

  const perspective = raw.relationship_perspectives
  const following = perspective?.following ?? legacy?.following
  const followedBy = perspective?.followed_by ?? legacy?.followed_by
  const relationship = following === undefined && followedBy === undefined
    ? null
    : Result.getOrNull(validRelationship({ following: following ?? false, followedBy: followedBy ?? false }))
  const missing: Array<[keyof XUser, unknown]> = [
    ["followers", raw.relationship_counts?.followers ?? legacy?.followers_count],
    ["following", raw.relationship_counts?.following ?? legacy?.friends_count],
    ["posts", raw.tweet_counts?.tweets ?? legacy?.statuses_count],
    ["likes", raw.action_counts?.favorites_count ?? legacy?.favourites_count],
    ["bio", raw.profile_bio ?? legacy?.description],
    ["website", raw.profile_bio ?? legacy?.entities],
    ["location", raw.location ?? legacy?.location],
    ["avatarUrl", raw.avatar ?? legacy?.profile_image_url_https],
    ["bannerUrl", raw.banner ?? legacy?.profile_banner_url ?? legacy?.profile_image_url_https],
    ["joinedAt", raw.core?.created_at_ms ?? raw.core?.created_at ?? legacy?.created_at],
    ["pinnedPostIds", raw.pinned_items ?? legacy?.pinned_tweet_ids_str ?? legacy?.followers_count]
  ]
  const unknown = missing.flatMap(([field, value]) => value === undefined ? [field] : [])
  return Result.succeed({
    user: XUser.make(user.success, { disableChecks: true }),
    relationship,
    ...(unknown.length === 0 ? {} : { unknown })
  })
}
