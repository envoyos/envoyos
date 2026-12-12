/**
 * Example people and posts for the product pages, built as tide's own domain values so each component is shown with
 * exactly what the app hands it. Every name, handle, post and number is invented. Pictures come from picsum.photos and
 * videos from public test files, never from X.
 */
import * as DateTime from "effect/DateTime"
import { XPostId, XUserId } from "../../examples/domain/Ids.ts"
import { PostCard } from "../../examples/domain/library/PostCard.ts"
import { type XCard, type XEntities, type XMedia, XPost } from "../../examples/domain/x/XPost.ts"
import { XUser } from "../../examples/domain/x/XUser.ts"

/** Loaded once, so ages and countdowns move on from when the page opened. */
export const NOW = Date.now()
const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** A moment `ms` before now; negative is after. */
export const ago = (ms: number): DateTime.Utc => DateTime.makeUnsafe(NOW - ms)
export const minutes = (count: number) => count * MINUTE
export const hours = (count: number) => count * HOUR

let nextId = 0
const newPostId = () => XPostId.make(`18700000000000${String(nextId++).padStart(5, "0")}`)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const person = (fields: Partial<ConstructorParameters<typeof XUser>[0]> & Pick<XUser, "handle" | "name">) =>
  new XUser({
    id: XUserId.make(String(1000 + fields.handle.length * 7919)),
    bio: null,
    location: null,
    website: null,
    avatarUrl: null,
    bannerUrl: null,
    verified: false,
    verifiedType: null,
    protected: false,
    joinedAt: DateTime.makeUnsafe("2019-03-14T00:00:00Z"),
    followers: 1_204,
    following: 310,
    posts: 2_840,
    likes: null,
    pinnedPostIds: [],
    ...fields
  })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const MIRA = person({
  handle: "mira_builds",
  name: "Mira Okafor",
  bio: "Typed effects, untyped coffee. DX at a devtools startup.",
  location: "Lagos",
  website: "mira.example.com",
  avatarUrl: "https://picsum.photos/id/64/200/200",
  bannerUrl: "https://picsum.photos/id/1018/1500/500",
  verified: true,
  followers: 18_420,
  following: 612,
  posts: 9_311
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const KAITO = person({
  handle: "kaito_onchain",
  name: "Kaito Mori",
  bio: "Identity, names and the agents that use them.",
  avatarUrl: "https://picsum.photos/id/91/200/200",
  bannerUrl: "https://picsum.photos/id/1036/1500/500",
  verified: true,
  verifiedType: "Business",
  followers: 52_300,
  following: 402,
  posts: 12_840
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const LENA = person({
  handle: "lena_ships",
  name: "Lena Varga",
  bio: "Indie maker. 3 products, 1 cat, 0 weekends.",
  avatarUrl: "https://picsum.photos/id/65/200/200",
  followers: 3_120,
  following: 880
})

/**
 * Someone whose profile image X no longer serves: the initial shows instead.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const THEO = person({
  handle: "theo_ts",
  name: "Theo Park",
  bio: "Writing about TypeScript internals.",
  avatarUrl: "https://pbs.twimg.com/profile_images/0/tide-kit-gone_normal.jpg",
  protected: true,
  followers: 940,
  following: 1_020
})

type Piece =
  | string
  | { readonly mention: string }
  | { readonly hashtag: string }
  | { readonly link: string; readonly display: string }

/**
 * A post's text from pieces, with each entity at its code-point position, as X sends them.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const textOf = (...pieces: ReadonlyArray<Piece>): { text: string; entities: XEntities } => {
  let text = ""
  const urls: Array<XEntities["urls"][number]> = []
  const mentions: Array<XEntities["mentions"][number]> = []
  const hashtags: Array<XEntities["hashtags"][number]> = []
  for (const piece of pieces) {
    const start = Array.from(text).length
    if (typeof piece === "string") {
      text += piece
    } else if ("mention" in piece) {
      text += `@${piece.mention}`
      mentions.push({ handle: piece.mention, xUserId: null, indices: [start, start + piece.mention.length + 1] })
    } else if ("hashtag" in piece) {
      text += `#${piece.hashtag}`
      hashtags.push({ text: piece.hashtag, indices: [start, start + piece.hashtag.length + 1] })
    } else {
      const short = "https://t.co/kitlink"
      text += short
      urls.push({
        url: short,
        expandedUrl: piece.link,
        displayUrl: piece.display,
        indices: [start, start + short.length]
      })
    }
  }
  return { text, entities: { urls, mentions, hashtags, cashtags: [] } }
}

export const COUNTS = { views: 48_200, likes: 1_240, replies: 86, reposts: 132, quotes: 18, bookmarks: 410 }

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const post = (
  author: XUser,
  body: { text: string; entities: XEntities },
  fields: Partial<ConstructorParameters<typeof XPost>[0]> = {}
) =>
  new XPost({
    id: newPostId(),
    authorId: author.id,
    text: body.text,
    displayRange: [0, Array.from(body.text).length],
    entities: body.entities,
    lang: "en",
    createdAt: ago(hours(3)),
    conversationId: null,
    replyTo: null,
    quoteOf: null,
    repostOf: null,
    isLong: false,
    media: [],
    card: null,
    poll: null,
    article: null,
    counts: COUNTS,
    editIds: [],
    communityNote: null,
    sensitive: false,
    ...fields
  })

export const photo = (id: number, width: number, height: number): Extract<XMedia, { readonly kind: "photo" }> => ({
  kind: "photo",
  mediaKey: `3_${id}`,
  url: `https://picsum.photos/id/${id}/${width}/${height}`,
  width,
  height,
  altText: null
})

/**
 * Public test videos: an MP4 file, and Mux's HLS test stream for a video X sends only as a playlist.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const VIDEO: XMedia = {
  kind: "video",
  mediaKey: "7_flower",
  posterUrl: "https://picsum.photos/id/306/1280/720",
  width: 1280,
  height: 720,
  altText: null,
  durationMs: 5_000,
  variants: [{
    url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    contentType: "video/mp4",
    bitrate: 832_000
  }]
}

const STREAM: XMedia = {
  kind: "video",
  mediaKey: "7_stream",
  posterUrl: "https://picsum.photos/id/433/1280/720",
  width: 1280,
  height: 720,
  altText: null,
  durationMs: 634_000,
  variants: [{
    url: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    contentType: "application/x-mpegURL",
    bitrate: null
  }]
}

const GIF: XMedia = {
  kind: "gif",
  mediaKey: "16_flower",
  posterUrl: "https://picsum.photos/id/152/800/450",
  width: 800,
  height: 450,
  altText: "A flower opening",
  durationMs: null,
  variants: [{
    url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    contentType: "video/mp4",
    bitrate: 0
  }]
}

const LINK_CARD: XCard = {
  kind: "summary_large_image",
  url: "https://effect.website",
  title: "Effect: the missing standard library for TypeScript",
  description: "Build robust apps with typed errors, resources and concurrency.",
  domain: "effect.website",
  image: { url: "https://picsum.photos/id/180/1200/628", width: 1200, height: 628, altText: null }
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const card = (author: XUser, body: XPost, quoted: PostCard["quoted"] = null) =>
  new PostCard({ post: body, author, quoted })

/**
 * Text with a link, a mention and a hashtag.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const TEXT_POST = card(
  MIRA,
  post(
    MIRA,
    textOf(
      "Typed errors changed how I review code. I read the signature and I know what can go wrong. Notes from a week with ",
      { mention: "EffectTS_" },
      ": ",
      { link: "https://mira.example.com/typed-errors", display: "mira.example.com/typed-errors" },
      " ",
      { hashtag: "typescript" }
    )
  )
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const REPLY_POST = card(
  LENA,
  post(LENA, textOf("Same. The moment the error channel showed up in the types, half my try/catch blocks went away."), {
    replyTo: { postId: TEXT_POST.post.id, userId: MIRA.id, handle: "mira_builds" },
    createdAt: ago(minutes(42)),
    counts: { ...COUNTS, views: 3_100, likes: 64, replies: 4, reposts: 2, quotes: 0 }
  })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const LINK_POST = card(
  KAITO,
  post(KAITO, textOf("If you build agents in TypeScript, read this twice."), {
    card: LINK_CARD,
    createdAt: ago(hours(30))
  })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const QUOTE_POST = card(
  KAITO,
  post(KAITO, textOf("This is the clearest write-up of the idea I've seen."), {
    quoteOf: TEXT_POST.post.id,
    createdAt: ago(hours(5))
  }),
  { post: TEXT_POST.post, author: MIRA }
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const UNKNOWN_AUTHOR_POST = new PostCard({
  post: post(THEO, textOf("A post whose author tide never saw.")),
  author: null,
  quoted: null
})

/**
 * One post per media layout: one, two, three and four photos.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const PHOTO_POSTS = [
  card(LENA, post(LENA, textOf("Shipped the new onboarding today."), { media: [photo(1015, 1600, 1067)] })),
  card(LENA, post(LENA, textOf("Before and after."), { media: [photo(1025, 1200, 1500), photo(1024, 1200, 1500)] })),
  card(
    LENA,
    post(LENA, textOf("Three screens from the redesign."), {
      media: [photo(1035, 1200, 1600), photo(1039, 1600, 1067), photo(1043, 1600, 1067)]
    })
  ),
  card(
    LENA,
    post(LENA, textOf("The week in four pictures."), {
      media: [photo(1050, 1600, 1067), photo(1051, 1600, 1067), photo(1053, 1600, 1067), photo(1056, 1600, 1067)]
    })
  )
] as const

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const VIDEO_POST = card(
  MIRA,
  post(MIRA, textOf("Ten seconds of a flower, because why not."), { media: [VIDEO] })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const STREAM_POST = card(KAITO, post(KAITO, textOf("The full talk, streamed."), { media: [STREAM] }))

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const GIF_POST = card(LENA, post(LENA, textOf("Me when the build passes first try."), { media: [GIF] }))

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const MISSING_PHOTO_POST = card(
  LENA,
  post(LENA, textOf("A photo X no longer serves."), {
    media: [{ ...photo(1, 1200, 800), url: "https://pbs.twimg.com/media/tide-kit-missing.jpg" }]
  })
)

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const SENSITIVE_POST = card(
  LENA,
  post(LENA, textOf("Marked sensitive by its author."), { media: [photo(1062, 1600, 1067)], sensitive: true })
)
