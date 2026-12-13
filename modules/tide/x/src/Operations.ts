/**
 * Which operations of X's web API tide reads. The extension and the server share this list: anything not on it is
 * dropped, and anything that touches messages, credentials, settings or payments is refused, whatever the list says.
 *
 * @since 0.0.1
 */
import type { Surface } from "@envoyos/tide-domain/x/Surface"

/**
 * What happens to a captured response: `parsed` now, `kept` for a later parser (stored, read from phase 7), `dropped`
 * (not tide's business), or `refused` (must never be kept).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CaptureRule = "parsed" | "kept" | "dropped" | "refused"

/** The feeds and pages whose posts tide reads now, and the surface each serves. */
const PARSED: Readonly<Record<string, Surface>> = {
  HomeTimeline: "forYou",
  HomeLatestTimeline: "following",
  TweetDetail: "post",
  TweetResultByRestId: "post",
  TweetResultsByRestIds: "post",
  UserByScreenName: "profile",
  UserByRestId: "profile",
  UsersByRestIds: "profile",
  UserTweets: "profile",
  UserTweetsAndReplies: "profile",
  UserOriginalsTimeline: "profile",
  UserRepliesTimeline: "profile",
  UserRepostsTimeline: "profile",
  UserMedia: "profile",
  UserHighlightsTweets: "profile",
  Likes: "profile",
  followersQuery: "profile",
  followingQuery: "profile",
  verifiedFollowersQuery: "profile",
  Followers: "profile",
  Following: "profile",
  BlueVerifiedFollowers: "profile",
  FollowersYouKnow: "profile",
  SearchTimeline: "search",
  Bookmarks: "bookmarks",
  NotificationsTimeline: "notifications",
  ExplorePage: "explore",
  GenericTimelineById: "explore",
  ListLatestTweetsTimeline: "list",
  CommunityTweetsTimeline: "list",
  SidebarUserRecommendations: "other",
  CreateTweet: "other",
  // The account's own posts on its analytics page: text, media and organic counts.
  contentPageQuery: "other",
  // X's newer client names for the same pages, seen in the owner's recording on 2026-12-11 (the hook reported them as
  // unknown): the Following tab, Explore and Creator Studio's top posts, search, likes and bookmarks, profile tabs,
  // articles, people lists and cards, and a notification's detail.
  HomeLatestTimelineQuery: "following",
  explorePageQuery: "explore",
  genericTimelineQuery: "explore",
  AiTrendById: "explore",
  SearchByRawQuery: "search",
  likesQuery: "profile",
  BookmarkTimeline: "bookmarks",
  UserVideoTimeline: "profile",
  UserArticlesTweets: "profile",
  ArticleByTweetId: "post",
  userHoverCardBodyQuery: "profile",
  userFollowersQuery: "profile",
  followersYouFollowQuery: "profile",
  whoToFollowListQuery: "other",
  relevantPeopleSidebarUsersQuery: "other",
  notificationDetailQuery: "notifications"
}

/** Responses kept for the parsers that come next: the account's own actions, analytics, trends, lists of people. */
const KEPT = new Set([
  "FavoriteTweet",
  "UnfavoriteTweet",
  "CreateRetweet",
  "DeleteRetweet",
  "CreateBookmark",
  "DeleteBookmark",
  "CreateShareLink",
  "DeleteTweet",
  "/1.1/friendships/create.json",
  "/1.1/friendships/destroy.json",
  "/2/timeline/feedback.json",
  "/1.1/friends/following/list.json",
  "/1.1/followers/list.json",
  "/1.1/users/recommendations.json",
  "accountOverviewDailyQuery",
  "audienceOverviewDataQuery",
  "mediaMetricsQuery",
  "videoListProviderQuery",
  "liveOverviewProviderQuery",
  "spacesOverviewProviderQuery",
  "ExploreSidebar",
  "AboutAccountQuery",
  "AudioSpaceById",
  // Newer client names (2026-12-11): trend and news sidebars, and the bookmark, undo-repost and share actions.
  "exploreSidebarQuery",
  "newsSidebarQuery",
  "BookmarkAdd",
  "BookmarkDelete",
  "retweetButtonUnretweetMutation",
  "shareButtonCreateShareLinkMutation"
])

// X's background requests looked at (2026-12-11) and not wanted: badge counts, the viewer's client context and flows,
// feature switches and education prompts, sports and live streams, Premium and money, the compose audience menu, recent
// searches and typeahead, topic snoozing and pinned lists. Neither kept nor reported as unknown, so the drift report
// stays about operations nobody has looked at yet.
const BACKGROUND = new Set([
  "fetchNotificationBadgeCountsQuery",
  "/2/badge_count/badge_count.json",
  "/1.1/graphql/viewer_context.json",
  "/1.1/flow/timeline.json",
  "/1.1/hashflags.json",
  "earlyActiveUserRequestQuery",
  "grokTabEducationQuery",
  "videoPreferencesQuery",
  "useReportNotificationsSeenMutation",
  "pinnedTimelinesQuery",
  "PremiumHubQuery",
  "BroadcastQuery",
  "recentSearchesUsersQuery",
  "/1.1/search/typeahead.json",
  "globalSearchTypeaheadQuery",
  "AudienceMenuCommunitiesQuery",
  "smartTagAttachmentCardQuery",
  "snoozeTopicsMenuQuery",
  "sportsRailScoresFollowsQuery",
  "UserSportsProfile",
  "HistoryFoldersQuery",
  "listHoverCardBodyQuery"
])

/**
 * Whether `operation` is one of X's background requests already looked at and not wanted: dropped without being
 * reported as unknown. Live stream status paths carry an id, so they match by prefix.
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const isBackground = (operation: string): boolean =>
  BACKGROUND.has(operation) || operation.startsWith("/1.1/live_video_stream/")

// Whatever names an operation that touches direct messages, X's chat, credentials, account delegation, settings,
// sign-in or payments: never kept, even if a list above named it by mistake.
const NEVER = [
  "dm",
  "xchat",
  "inbox",
  "message",
  "jwt",
  "token",
  "delegat",
  "password",
  "login",
  "logout",
  "setting",
  "payment",
  "payusergate",
  "accountswitch",
  "subscription",
  "verify_credentials",
  "/account/"
]

/**
 * Whether `operation` (a GraphQL operation's name, or a REST path) touches what tide must never keep.
 *
 * **Example** (Messages and tokens are refused)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { isNeverKept } from "@envoyos/tide-x/Operations"
 *
 * assert.isTrue(isNeverKept("DMInboxTimeline"))
 * assert.isTrue(isNeverKept("grokAccountJwtQuery"))
 * assert.isFalse(isNeverKept("HomeTimeline"))
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isNeverKept = (operation: string): boolean => {
  const lower = operation.toLowerCase()
  return NEVER.some((fragment) => lower.includes(fragment))
}

/**
 * What happens to a response of `operation`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const captureRule = (operation: string): CaptureRule => {
  if (isNeverKept(operation)) return "refused"
  if (operation in PARSED) return "parsed"
  if (KEPT.has(operation)) return "kept"
  return "dropped"
}

/**
 * The surface a parsed operation's posts were served on; `other` for anything else.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const surfaceOf = (operation: string): Surface => PARSED[operation] ?? "other"

/**
 * Every operation tide parses or keeps, for the extension's allowlist.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ALLOWED_OPERATIONS: ReadonlyArray<string> = [...Object.keys(PARSED), ...KEPT].sort()
