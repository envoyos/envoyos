// Posts for service-level tests of what tide keeps of a post: a plain one, changed field by field where a test needs it.
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import * as DateTime from "effect/DateTime"

/** A post with nothing but its text: no media, card, reply or quote; 1 like and 100 views. */
export const plainPost = (fields: Partial<XPost> = {}): XPost =>
  XPost.make({
    id: "1" as XPostId,
    authorId: "2" as XUserId,
    text: "a post",
    displayRange: [0, 6],
    entities: { urls: [], mentions: [], hashtags: [], cashtags: [] },
    lang: "en",
    createdAt: DateTime.makeUnsafe(Date.UTC(2026, 11, 9)),
    conversationId: "1" as XPostId,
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
    sensitive: false,
    ...fields
  })
