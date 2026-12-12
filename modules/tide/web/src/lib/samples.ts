// The shapes the captured-data screens' skeletons are measured from while they load: a post, a person, a session.
// Never shown as content.
import { Account } from "@envoyos/tide-domain/accounts/Account"
import { BrowsingSession } from "@envoyos/tide-domain/activity/Activity"
import { AccountId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"

const EPOCH = DateTime.makeUnsafe(0)

export const SAMPLE_PERSON = new XUser({
  id: XUserId.make("1000"),
  handle: "someone",
  name: "Someone on X",
  bio: "A line or two about who they are, as their profile puts it.",
  location: null,
  website: null,
  avatarUrl: null,
  bannerUrl: null,
  verified: false,
  verifiedType: null,
  protected: false,
  joinedAt: null,
  followers: 1_000,
  following: 100,
  posts: 1_000,
  likes: null,
  pinnedPostIds: []
})

export const SAMPLE_POST = new PostCard({
  post: new XPost({
    id: XPostId.make("2000"),
    authorId: SAMPLE_PERSON.id,
    text: "A post as it was captured, long enough to wrap onto a second line of the card, and then a third one.",
    displayRange: [0, 102],
    entities: { urls: [], mentions: [], hashtags: [], cashtags: [] },
    lang: "en",
    createdAt: EPOCH,
    conversationId: null,
    replyTo: null,
    quoteOf: null,
    repostOf: null,
    isLong: false,
    media: [],
    card: null,
    poll: null,
    article: null,
    counts: { views: 1_000, likes: 10, replies: 1, reposts: 1, quotes: 0, bookmarks: 0 },
    editIds: [],
    communityNote: null,
    sensitive: false
  }),
  author: SAMPLE_PERSON,
  quoted: null
})

export const SAMPLE_SESSION = new BrowsingSession({
  startedAt: EPOCH,
  endedAt: DateTime.makeUnsafe(18 * 60_000),
  pages: 9,
  read: 14,
  engaged: 3,
  style: "engaging",
  engagedShare: 0.21
})

export const SAMPLE_ACCOUNTS: ReadonlyArray<Account> = [1, 2, 3].map((n) =>
  new Account({
    id: AccountId.make(`account_01jf8zq3m27ab8c4d5e6f7g8h${n}`),
    userId: UserId.make("user_01jf8zq3m27ab8c4d5e6f7g8h1"),
    xUserId: null,
    handle: "an_account",
    colour: "#7c7d82",
    role: "main",
    verifiedAt: EPOCH,
    createdAt: EPOCH,
    archivedAt: null
  })
)
