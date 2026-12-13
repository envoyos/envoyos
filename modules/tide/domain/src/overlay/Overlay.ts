/**
 * What the extension shows inside X for the posts and people in view: the open suggestion that answers a post, the
 * suggestion a post was matched to, and where an author stands (their circle, the reply rule, whether they wait for an
 * answer). Only ids and handles the user's data holds come back; the rest are left out.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { AccountColour } from "../accounts/Account.ts"
import { AccountId, SuggestionId, XPostId, XUserId } from "../Ids.ts"
import { PersonStanding } from "../people/Person.ts"
import { SuggestionKind } from "../suggestions/Kinds.ts"
import { Priority } from "../suggestions/Lifecycle.ts"

/**
 * The most post ids, and the most handles, one overlay read takes.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const OVERLAY_MAX_IDS = 50

/**
 * An angle is cut to this many characters for the dot's hover.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const OVERLAY_ANGLE_CHARS = 140

/**
 * One of the user's accounts as the overlay marks it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class OverlayAccount
  extends Schema.Class<OverlayAccount>("@envoyos/tide-domain/overlay/Overlay/OverlayAccount")({
    id: AccountId,
    handle: Schema.String,
    colour: AccountColour,
    avatarUrl: Schema.optionalKey(Schema.String)
  })
{}

/**
 * A post in view that tide has something on: the open suggestion answering it (a reply, mention reply or quote), and
 * the suggestion it was posted for when it is one of the user's own posts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class OverlayPost extends Schema.Class<OverlayPost>("@envoyos/tide-domain/overlay/Overlay/OverlayPost")({
  postId: XPostId,
  open: Schema.NullOr(Schema.Struct({
    suggestionId: SuggestionId,
    accountId: AccountId,
    kind: SuggestionKind,
    angle: Schema.String,
    priority: Priority,
    expiresAt: Schema.NullOr(Schema.DateTimeUtc)
  })),
  posted: Schema.NullOr(Schema.Struct({ suggestionId: SuggestionId, accountId: AccountId }))
}) {}

/**
 * An author in view that tide knows: where they stand, and the accounts they wait on for an answer, since when.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class OverlayPerson extends Schema.Class<OverlayPerson>("@envoyos/tide-domain/overlay/Overlay/OverlayPerson")({
  handle: Schema.String,
  xUserId: XUserId,
  ...PersonStanding.fields,
  waiting: Schema.Array(Schema.Struct({ accountId: AccountId, since: Schema.DateTimeUtc }))
}) {}

/**
 * What `GET /tide/overlay` answers: the user's accounts, then only the posts and people it has something on.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class OverlayAnswer extends Schema.Class<OverlayAnswer>("@envoyos/tide-domain/overlay/Overlay/OverlayAnswer")({
  accounts: Schema.Array(OverlayAccount),
  posts: Schema.Array(OverlayPost),
  people: Schema.Array(OverlayPerson)
}) {}
