/**
 * People as tide shows them: a profile with its history and how they stand towards each of the user's accounts, the
 * interactions between them, the smart lists they are in, and where they stand with the owner.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, SuggestionId } from "../Ids.ts"
import { PostCard } from "../library/PostCard.ts"
import { XAbout, XUser } from "../x/XUser.ts"
import { PersonStats } from "./PeopleStats.ts"
import { SMART_LISTS } from "./SmartLists.ts"

/**
 * A smart list's name.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SmartListName = Schema.Literals(SMART_LISTS)

/**
 * Where a person stands with the owner, from memory: the circle they sit in (the newest, when several) and whether to
 * reply to them. An entry for one account counts only for that account.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PersonStanding = Schema.Struct({
  circle: Schema.NullOr(Schema.String),
  reply: Schema.NullOr(Schema.Literals(["never", "careful", "always"]))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PersonStanding = typeof PersonStanding.Type

/**
 * How a person stands towards one of the user's accounts, since when, and the lists they are in for it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PersonRelation
  extends Schema.Class<PersonRelation>("@envoyos/uikit/examples/domain/people/Person/PersonRelation")({
    accountId: AccountId,
    follows: Schema.Boolean,
    followedBy: Schema.Boolean,
    updatedAt: Schema.DateTimeUtc,
    lists: Schema.Array(SmartListName)
  })
{}

/**
 * A person in full: profile, "About this account", follower counts over time, standing per account and its changes,
 * and where they stand with the owner (memory with no account).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PersonDetail
  extends Schema.Class<PersonDetail>("@envoyos/uikit/examples/domain/people/Person/PersonDetail")({
    profile: XUser,
    about: Schema.NullOr(XAbout),
    history: Schema.Array(Schema.Struct({
      at: Schema.DateTimeUtc,
      followers: Schema.Int,
      following: Schema.Int,
      posts: Schema.Int
    })),
    relations: Schema.Array(PersonRelation),
    changes: Schema.Array(Schema.Struct({
      accountId: AccountId,
      change: Schema.Literals(["followed", "unfollowed", "followedBy", "unfollowedBy"]),
      at: Schema.DateTimeUtc
    })),
    standing: PersonStanding,
    /** How they and each account answered each other over 30 days. */
    stats: Schema.Array(PersonStats).pipe(
      Schema.withDecodingDefaultKey(Effect.succeed([])),
      Schema.withConstructorDefault(Effect.succeed([]))
    )
  })
{}

/**
 * One interaction between a person and one of the user's accounts: theirs on the account, or the account's on them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Interaction extends Schema.Class<Interaction>("@envoyos/uikit/examples/domain/people/Person/Interaction")({
  direction: Schema.Literals(["fromThem", "fromAccount"]),
  kind: Schema.String,
  at: Schema.DateTimeUtc,
  post: Schema.NullOr(PostCard),
  text: Schema.NullOr(Schema.String)
}) {}

/**
 * A person in a smart list, with what put them there: interactions recently each way, and posts of theirs read.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ListedPerson
  extends Schema.Class<ListedPerson>("@envoyos/uikit/examples/domain/people/Person/ListedPerson")({
    profile: XUser,
    follows: Schema.Boolean,
    followedBy: Schema.Boolean,
    fromThem: Schema.Int,
    fromAccount: Schema.Int,
    read: Schema.Int,
    lastInteractionAt: Schema.NullOr(Schema.DateTimeUtc),
    standing: PersonStanding
  })
{}

/**
 * A person waiting for one of the user's accounts: who, the post to answer, where they stand with the owner, since
 * when, and the open mention reply that answers it, if one does.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class WaitingPerson
  extends Schema.Class<WaitingPerson>("@envoyos/uikit/examples/domain/people/Person/WaitingPerson")({
    accountId: AccountId,
    person: XUser,
    post: PostCard,
    standing: PersonStanding,
    waitingSince: Schema.DateTimeUtc,
    suggestionId: Schema.NullOr(SuggestionId),
    stats: PersonStats
  })
{}
