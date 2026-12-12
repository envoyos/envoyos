// Suggestions and posts for the suggestion components' tests: one plain value each, changed where a test needs it.
import { AccountId, SuggestionId, type XPostId, type XUserId } from "@envoyos/tide-domain/Ids"
import { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"

export const ACCOUNT = {
  id: AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1"),
  handle: "envoy_builds",
  colour: "#2f6fed",
  avatarUrl: null
}

/** A proposed post for `ACCOUNT`, expiring a year out. */
export const suggestionOf = (fields: Partial<Suggestion> = {}): Suggestion =>
  new Suggestion({
    id: SuggestionId.make("suggestion_01jf8zq3m27ab8c4d5e6f7g8h1"),
    accountId: ACCOUNT.id,
    kind: "post",
    status: "proposed",
    draft: { kind: "post", text: "Typed errors are documentation." },
    yourDraft: null,
    why: null,
    priority: "today",
    targetPostId: null,
    targetAuthorId: null,
    suggestedAt: null,
    scheduledAt: null,
    expiresAt: DateTime.makeUnsafe("2027-12-10T10:00:00Z"),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: { kind: "server", reason: "test" },
    lastNote: null,
    createdAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    updatedAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    ...fields
  })

/** A captured post by @kentcdodds with `text` and nothing else. */
export const postCardOf = (id: string, text: string): PostCard =>
  new PostCard({
    post: XPost.make({
      id: id as XPostId,
      authorId: "2" as XUserId,
      text,
      displayRange: [0, text.length],
      entities: { urls: [], mentions: [], hashtags: [], cashtags: [] },
      lang: "en",
      createdAt: DateTime.makeUnsafe("2026-12-10T09:00:00Z"),
      conversationId: id as XPostId,
      replyTo: null,
      quoteOf: null,
      repostOf: null,
      isLong: false,
      media: [],
      card: null,
      poll: null,
      article: null,
      counts: { views: 100, likes: 1, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 },
      editIds: [],
      communityNote: null,
      sensitive: false
    }),
    author: XUser.make({
      id: "2" as XUserId,
      handle: "kentcdodds",
      name: "Kent C. Dodds",
      bio: null,
      location: null,
      website: null,
      avatarUrl: null,
      bannerUrl: null,
      verified: false,
      verifiedType: null,
      protected: false,
      joinedAt: null,
      followers: 0,
      following: 0,
      posts: 0,
      likes: null,
      pinnedPostIds: []
    }),
    quoted: null
  })
