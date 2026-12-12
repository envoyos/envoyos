/**
 * What waits for an answer: replies, mentions and quotes of the user's accounts, and X's notifications.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { PostCard } from "../library/PostCard.ts"
import { XUser } from "../x/XUser.ts"

/**
 * A reply to, mention of or quote of one of the user's accounts, and whether the account answered it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Mention extends Schema.Class<Mention>("@envoyos/tide-domain/mentions/Mention/Mention")({
  card: PostCard,
  kind: Schema.Literals(["replied", "mentioned", "quoted"]),
  at: Schema.DateTimeUtc,
  answered: Schema.Boolean
}) {}

/**
 * A notification as X showed it, with the people and posts it was about.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Notification extends Schema.Class<Notification>("@envoyos/tide-domain/mentions/Mention/Notification")({
  id: Schema.String,
  kind: Schema.String,
  message: Schema.String,
  url: Schema.NullOr(Schema.String),
  at: Schema.DateTimeUtc,
  actors: Schema.Array(XUser),
  posts: Schema.Array(PostCard)
}) {}
