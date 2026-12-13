/**
 * The tools that read what X showed the owner's accounts: posts, people, mentions, trends and results.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import * as Struct from "effect/Struct"
import { FeedMix, NicheScore, TrendSeen } from "../feeds/Feeds.ts"
import { HealthDay, HealthFlag } from "../health/Health.ts"
import { XPostId } from "../Ids.ts"
import { PostCard, PostDetail, Thread } from "../library/PostCard.ts"
import { Mention } from "../mentions/Mention.ts"
import { Interaction, PersonDetail, SmartListName } from "../people/Person.ts"
import { ByTag } from "../results/ByTag.ts"
import { AnalyticsPoint, Growth, PostStory } from "../results/Results.ts"
import { SourceStat } from "../suggestions/SourceStats.ts"
import { XUser } from "../x/XUser.ts"
import { inline } from "./Parameters.ts"
import {
  AccountRef,
  Days,
  ListOf,
  PageOf,
  Paging,
  PersonRef,
  ShortMemory,
  ShortPerson,
  ShortPost,
  Since
} from "./Shapes.ts"
import { ToolFailure } from "./ToolFailure.ts"

const XPostIdParam = inline(XPostId)

/**
 * Where `tide_posts_since` reads from: a feed X showed, a search, a list, a profile (with `author`), the account's own
 * posts, or its bookmarks.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PostSource = Schema.Literals(["home", "following", "search", "lists", "profile", "own", "bookmarks"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PostSource = typeof PostSource.Type

const Suggested = Schema.NullOr(Schema.String)

const ActivityCell = Schema.Struct({ weekday: Schema.Int, hour: Schema.Int, activity: Schema.Number })

/**
 * `tide_posts_since`: posts the account saw (or made), newest or fastest growing first.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PostsSince = Tool.make("tide_posts_since", {
  description: "Posts the account saw, with source, age and open suggestion. q and author search; sort growing " +
    "for what is moving.",
  parameters: Schema.Struct({
    account: AccountRef,
    since: Since,
    source: Schema.optionalKey(PostSource),
    author: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(16))),
    q: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
    sort: Schema.optionalKey(Schema.Literals(["newest", "growing"])),
    ...Paging
  }),
  success: ListOf(
    Schema.Struct({
      post: ShortPost,
      source: Schema.String,
      ageMinutes: Schema.Int,
      suggestion: Suggested,
      window: Schema.Boolean
    }),
    PostCard
  ),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_posts_get`: posts in full, with their thread on request, an own post's story, and the memory about each.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PostsGet = Tool.make("tide_posts_get", {
  description: "Posts in full by id; thread true adds the conversation around each. Own posts come with their story.",
  parameters: Schema.Struct({
    posts: Schema.Array(XPostIdParam).check(Schema.isMinLength(1), Schema.isMaxLength(20)),
    thread: Schema.optionalKey(Schema.Boolean)
  }),
  success: Schema.Array(Schema.Struct({
    post: PostDetail,
    thread: Schema.NullOr(Thread),
    story: Schema.NullOr(PostStory),
    memory: Schema.Array(ShortMemory)
  })),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_people_get`: a person, what tide remembers about them, and their 20 latest interactions with the accounts.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PeopleGet = Tool.make("tide_people_get", {
  description: "A person: profile, relations, memory and recent interactions (one account's, given account).",
  parameters: Schema.Struct({ person: PersonRef, account: Schema.optionalKey(AccountRef) }),
  success: Schema.Struct({
    person: PersonDetail,
    memory: Schema.Array(ShortMemory),
    recent: Schema.Array(Interaction)
  }),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_people_search`: people by words, a smart list of an account, or a circle the owner keeps.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PeopleSearch = Tool.make("tide_people_search", {
  description: "People by q (handle, name, bio), by an account's list, or by circle. Give one of them.",
  parameters: Schema.Struct({
    q: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100))),
    list: Schema.optionalKey(SmartListName),
    account: Schema.optionalKey(AccountRef),
    circle: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(40))),
    ...Paging
  }),
  success: ListOf(ShortPerson, XUser),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_people_waiting`: people whose replies, mentions or quotes of the account are still unanswered, closest circle
 * first, then the longest waiting, with their 30-day reciprocity.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const PeopleWaiting = Tool.make("tide_people_waiting", {
  description: "People waiting on the account: their oldest unanswered reply, mention or quote this week, closest " +
    "circle first, with 30-day replies both ways.",
  parameters: Schema.Struct({ account: AccountRef, pageSize: Paging.pageSize, pageToken: Paging.pageToken }),
  success: PageOf(Schema.Struct({
    person: ShortPerson,
    post: ShortPost,
    kind: Schema.String,
    since: Schema.String,
    circle: Schema.NullOr(Schema.String),
    stats: Schema.Struct({ theirReplies: Schema.Int, yourReplies: Schema.Int, theirLikes: Schema.Int }),
    suggestion: Suggested
  })),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_mentions_since`: replies, mentions and quotes of the account, newest first.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MentionsSince = Tool.make("tide_mentions_since", {
  description: "Replies, mentions and quotes of the account, newest first, answered or not.",
  parameters: Schema.Struct({
    account: AccountRef,
    since: Since,
    unanswered: Schema.optionalKey(Schema.Boolean),
    ...Paging
  }),
  success: ListOf(
    Schema.Struct({
      post: ShortPost,
      kind: Schema.String,
      at: Schema.String,
      answered: Schema.Boolean,
      suggestion: Suggested,
      window: Schema.Boolean
    }),
    Mention
  ),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

/**
 * `tide_trends_list`: what X showed as trending, what the account's feed is made of, and how focused it is, in short:
 * the people X pushed as short persons, the niche score without its posts.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const TrendsList = Tool.make("tide_trends_list", {
  description: "Trends X showed the account, its feed's mix, and how focused the feed is on its niche.",
  parameters: Schema.Struct({ account: AccountRef, days: Days }),
  success: Schema.Struct({
    trends: Schema.Array(TrendSeen),
    mix: Schema.Struct({
      ...FeedMix.fields,
      pushed: Schema.Array(Schema.Struct({ person: ShortPerson, posts: Schema.Int }))
    }),
    // The score without the posts it was read from: those are `tide_posts_since`'s.
    niche: Schema.Struct(Struct.omit(NicheScore.fields, ["latest"]))
  }),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)

const Point = Schema.NullOr(AnalyticsPoint)

/**
 * `tide_results`: the accounts' own results, one view at a time.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const ResultsTool = Tool.make("tide_results", {
  description: "Own results by view: posts (repurposable; today: every account's, no account needed), byTag and " +
    "sources (days 28 or 90), bestTimes, growth, health.",
  parameters: Schema.Struct({
    account: Schema.optionalKey(AccountRef),
    view: Schema.Literals(["posts", "byTag", "sources", "bestTimes", "growth", "health"]),
    days: Days,
    repurposable: Schema.optionalKey(Schema.Boolean),
    today: Schema.optionalKey(Schema.Boolean),
    pageSize: Paging.pageSize,
    pageToken: Paging.pageToken
  }),
  success: Schema.Union([
    PageOf(Schema.Struct({
      post: ShortPost,
      account: Schema.String,
      latest: Point,
      after24h: Point,
      after72h: Point,
      relativeImpressions: Schema.optionalKey(Schema.Number)
    })),
    ByTag,
    Schema.Array(SourceStat),
    Schema.Struct({ basis: Schema.String, timeZone: Schema.String, best: Schema.Array(ActivityCell) }),
    Growth,
    Schema.Struct({
      days: Schema.Array(HealthDay),
      open: Schema.Array(HealthFlag),
      explanation: Schema.NullOr(Schema.String)
    })
  ]),
  failure: ToolFailure
}).annotate(Tool.Readonly, true)
