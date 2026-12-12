/**
 * X's `Tweet` objects read into `XPost`: a long post from its full note, media with every video variant, link cards,
 * polls, articles, quotes, reposts, replies, edits and community notes, and what the account that saw it had done.
 *
 * @since 0.0.1
 */
import { type XMedia, XPost, type XPostState } from "@envoyos/tide-domain/x/XPost"
import * as DateTime from "effect/DateTime"
import * as Base64 from "effect/encoding/Base64"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { RawArticle, type RawBindingValue, RawMedia, type RawTweet } from "./Raw.ts"
import { xDate } from "./Users.ts"

/**
 * A post read from a response, and what the account that saw it had done to it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ParsedPost {
  readonly post: XPost
  /** `null` when the response didn't say (a quoted post, a notification's, an analytics page's). */
  readonly state: XPostState | null
  /**
   * Counts the response didn't hold, set to 0 in `post`: an analytics page's post has no quotes. A sighting with
   * unknown counts keeps the ones known before.
   */
  readonly unknownCounts?: ReadonlyArray<keyof XPost["counts"]> | undefined
}

type RawEntities = NonNullable<NonNullable<RawTweet["legacy"]>["entities"]>

type EntityLists = { readonly [K in keyof RawEntities]?: RawEntities[K] | undefined }

// The current shape keeps each kind of entity on its own (`url_entities`, `details.hashtag_entities`, …); the older
// one, and a long post's note, keep them together.
const currentEntities = (raw: RawTweet): EntityLists => ({
  urls: raw.url_entities ?? raw.legacy?.entities?.urls,
  user_mentions: raw.mention_entities ?? raw.legacy?.entities?.user_mentions,
  hashtags: raw.details?.hashtag_entities ?? raw.legacy?.entities?.hashtags,
  symbols: raw.details?.cashtag_entities ?? raw.legacy?.entities?.symbols
})

const entitiesOf = (raw: EntityLists) => ({
  urls: (raw.urls ?? []).flatMap(({ display_url, expanded_url, indices, url }) =>
    url === undefined || indices === undefined
      ? []
      : [{ url, expandedUrl: expanded_url ?? url, displayUrl: display_url ?? url, indices }]
  ),
  mentions: (raw.user_mentions ?? []).map((mention) => ({
    handle: mention.screen_name,
    // A mention X couldn't resolve carries no numeric id.
    xUserId: mention.id_str !== undefined && /^[0-9]{1,20}$/.test(mention.id_str) ? mention.id_str : null,
    indices: mention.indices
  })),
  hashtags: (raw.hashtags ?? []).map((tag) => ({ text: tag.text, indices: tag.indices })),
  cashtags: (raw.symbols ?? []).map((tag) => ({ text: tag.text, indices: tag.indices }))
})

const decodeMedia = Schema.decodeUnknownResult(RawMedia)

// The current shape drops `media_key`; X's keys are a kind number and the media's id, rebuilt so a medium seen in
// either shape has one key (3 photo, 16 GIF, 13 video served by amplify, 7 any other video).
const mediaKeyOf = ({ id_str, media_key, media_url_https, type }: RawMedia): string | undefined => {
  if (media_key !== undefined || id_str === undefined) return media_key
  const kind = type === "photo" ? 3 : type === "animated_gif" ? 16 : media_url_https.includes("/amplify_") ? 13 : 7
  return `${kind}_${id_str}`
}

const mediaOf = (items: ReadonlyArray<unknown>): Array<XMedia> =>
  items.flatMap((item): Array<XMedia> => {
    const media = decodeMedia(item)
    if (Result.isFailure(media)) return []
    const { ext_alt_text, media_url_https, original_info, type, video_info } = media.success
    const media_key = mediaKeyOf(media.success)
    if (media_key === undefined) return []
    const size = { width: original_info?.width ?? 0, height: original_info?.height ?? 0 }
    if (type === "photo") {
      return [{ kind: "photo", mediaKey: media_key, url: media_url_https, ...size, altText: ext_alt_text ?? null }]
    }
    return [{
      kind: type === "video" ? "video" : "gif",
      mediaKey: media_key,
      posterUrl: media_url_https,
      ...size,
      altText: ext_alt_text ?? null,
      durationMs: video_info?.duration_millis ?? null,
      variants: (video_info?.variants ?? []).map((variant) => ({
        url: variant.url,
        contentType: variant.content_type,
        bitrate: variant.bitrate ?? null
      }))
    }]
  })

// A card's images, largest first: the first one there is shown.
const CARD_IMAGES = [
  "photo_image_full_size_large",
  "summary_photo_image_large",
  "thumbnail_image_large",
  "player_image_large",
  "photo_image_full_size",
  "summary_photo_image",
  "player_image",
  "thumbnail_image"
]

const cardOf = (raw: RawTweet, expand: (url: string) => string) => {
  const legacy = raw.card?.legacy
  if (legacy === undefined) return { card: null, poll: null }
  const values = new Map<string, RawBindingValue["value"]>(
    legacy.binding_values.map((binding) => [binding.key, binding.value])
  )
  const text = (key: string) => values.get(key)?.string_value ?? null

  if (/^poll\dchoice/.test(legacy.name)) {
    const choices = [1, 2, 3, 4].flatMap((n) => {
      const label = text(`choice${n}_label`)
      if (label === null) return []
      const votes = text(`choice${n}_count`)
      return [{ label, votes: votes === null ? null : Number(votes) }]
    })
    const endsAt = text("end_datetime_utc")
    return {
      card: null,
      poll: {
        choices,
        endsAt: endsAt === null ? null : DateTime.makeUnsafe(endsAt),
        final: values.get("counts_are_final")?.boolean_value ?? false
      }
    }
  }

  const imageKey = CARD_IMAGES.find((key) => values.get(key)?.image_value !== undefined)
  const image = imageKey === undefined ? undefined : values.get(imageKey)?.image_value
  const url = text("card_url") ?? legacy.url ?? null
  return {
    card: {
      kind: legacy.name,
      url: url === null ? null : expand(url),
      title: text("title"),
      description: text("description"),
      domain: text("domain") ?? text("vanity_url"),
      image: image === undefined ?
        null :
        { url: image.url, width: image.width ?? 0, height: image.height ?? 0, altText: image.alt ?? null }
    },
    poll: null
  }
}

const decodeArticle = Schema.decodeUnknownResult(RawArticle)

const articleOf = (raw: RawTweet) => {
  const result = raw.article?.article_results?.result
  if (result === undefined) return null
  const article = decodeArticle(result)
  if (Result.isFailure(article)) return null
  const { content_state, cover_media, cover_media_results, metadata, preview_text, rest_id, title } = article.success
  const blocks = content_state?.blocks?.flatMap((block) => block.text === undefined ? [] : [block.text])
  const published = metadata?.first_published_at_secs
  return {
    id: rest_id,
    title,
    previewText: preview_text ?? null,
    coverUrl: (cover_media_results?.result ?? cover_media)?.media_info?.original_img_url ?? null,
    publishedAt: published === undefined ? null : DateTime.makeUnsafe(published * 1000),
    text: blocks === undefined || blocks.length === 0 ? null : blocks.join("\n\n")
  }
}

// A post nested in another: a quote's or a repost's original, possibly behind X's visibility wrapper.
const nestedId = (result: unknown): string | null => {
  if (Predicate.hasProperty(result, "rest_id") && Predicate.isString(result.rest_id)) return result.rest_id
  return Predicate.hasProperty(result, "tweet") ? nestedId(result.tweet) : null
}

// Checked against the class's fields (the value is plain), then made an `XPost` without checking it again.
const validPost = Schema.decodeUnknownResult(Schema.toType(Schema.Struct(XPost.fields)))

// X's ids are Snowflakes: their top bits are the milliseconds since X's epoch. Posts a notification points at carry
// no date in the current shape; X's dates are whole seconds, so this one is too.
const snowflakeDate = (id: string) =>
  /^[0-9]{1,20}$/.test(id)
    ? DateTime.makeUnsafe(Math.floor((Number(BigInt(id) >> BigInt(22)) + 1_288_834_974_657) / 1000) * 1000)
    : null

// An analytics page names a post's author only by X's GraphQL node id: `base64("User:<id>")`.
const userIdOfNode = (id: string | undefined): string | undefined => {
  if (id === undefined) return undefined
  const decoded = Base64.decodeString(id)
  if (Result.isFailure(decoded)) return undefined
  return decoded.success.match(/^User:([0-9]{1,20})$/)?.[1]
}

// An analytics page's counts, from its organic metrics (a metric with no value is 0). It holds no quotes.
const organicCounts = (metrics: RawTweet["organic_metrics_total"]) => {
  if (metrics === undefined) return undefined
  const value = (type: string) => metrics.find((metric) => metric.metric_type === type)?.metric_value ?? 0
  return {
    favorite_count: value("Likes"),
    reply_count: value("Replies"),
    retweet_count: value("Retweets"),
    quote_count: 0,
    bookmark_count: value("Bookmark"),
    views: String(value("Impressions"))
  }
}

const postIdIn = (url: string | undefined) => url?.match(/\/status\/(\d+)/)?.[1]

/**
 * Whether `value` (a `Tweet`) holds a post rather than a reference to one: it has `details` (current shape) or a
 * `legacy` with something in it (older shape).
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const holdsPost = (value: object): boolean =>
  Predicate.hasProperty(value, "details") ||
  (Predicate.hasProperty(value, "legacy") && Predicate.isObject(value.legacy) && Object.keys(value.legacy).length > 0)

/**
 * The post in `raw`, in X's current shape or its older one, and what the account that saw it had done (when the
 * response says: `perspective`, or the older `legacy.favorited`). Fails with
 * X's issue when what it holds isn't a post tide can read.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const parsePost = (raw: RawTweet): Result.Result<ParsedPost, string> => {
  const legacy: NonNullable<RawTweet["legacy"]> = raw.legacy ?? {}
  const note = raw.note_tweet?.note_tweet_results.result
  const shortText = raw.details?.full_text ?? legacy.full_text
  if (shortText === undefined) return Result.fail("no full_text in details or legacy")
  const text = note?.text ?? shortText
  const authorId = raw.core?.user_results?.result?.rest_id ?? raw.core?.user_results?.rest_id ??
    legacy.user_id_str ?? userIdOfNode(raw.core?.user_results?.result?.id)
  if (authorId === undefined) return Result.fail("no author in core or legacy")
  const organic = organicCounts(raw.organic_metrics_total)
  const counts = raw.counts ?? (legacy.favorite_count === undefined && organic !== undefined ? organic : legacy)
  const { favorite_count, quote_count, reply_count, retweet_count } = counts
  if (
    favorite_count === undefined || reply_count === undefined || retweet_count === undefined ||
    quote_count === undefined
  ) {
    return Result.fail("no counts in counts or legacy")
  }
  const fromAnalytics = counts === organic
  const createdAt = raw.details?.created_at_ms !== undefined
    ? DateTime.makeUnsafe(raw.details.created_at_ms)
    : legacy.created_at !== undefined
    ? xDate(legacy.created_at)
    : snowflakeDate(raw.rest_id)
  if (createdAt === null) return Result.fail(`created_at isn't a date: ${legacy.created_at}`)

  const entities = currentEntities(raw)
  const urls = [...(note?.entity_set?.urls ?? []), ...(entities.urls ?? [])]
  const expand = (url: string) => urls.find((entry) => entry.url === url)?.expanded_url ?? url
  const { card, poll } = cardOf(raw, expand)
  const editIds = raw.edit_control?.edit_tweet_ids ?? raw.edit_control?.edit_control_initial?.edit_tweet_ids ?? []
  const views = raw.views?.count ?? (fromAnalytics ? organic?.views : undefined)
  const perspective = raw.perspective ?? legacy

  const replyToId = raw.reply_to_results?.rest_id ?? legacy.in_reply_to_status_id_str
  const replyUserId = raw.reply_to_user_results?.rest_id ?? raw.reply_to_user_results?.result?.rest_id ??
    legacy.in_reply_to_user_id_str
  // The current shape often leaves the replied-to person bare: their handle is then a mention's, or the author's own
  // when a thread continues.
  const replyHandle = raw.reply_to_user_results?.result?.core?.screen_name ?? legacy.in_reply_to_screen_name ??
    entities.user_mentions?.find((mention) => mention.id_str === replyUserId)?.screen_name ??
    (replyUserId === authorId ? raw.core?.user_results?.result?.core?.screen_name : undefined)

  const post = validPost({
    id: raw.rest_id,
    authorId,
    text,
    displayRange: note === undefined
      ? raw.details?.display_text_range ?? legacy.display_text_range ?? [0, [...text].length]
      : [0, [...text].length],
    entities: entitiesOf(note?.entity_set ?? entities),
    lang: legacy.lang ?? null,
    createdAt,
    conversationId: legacy.conversation_id_str ?? null,
    replyTo: replyToId === undefined ? null : {
      postId: replyToId,
      userId: replyUserId ?? null,
      handle: replyHandle ?? null
    },
    quoteOf: nestedId(raw.quoted_tweet_results?.result) ?? raw.quoted_tweet_results?.rest_id ??
      nestedId(raw.quoted_status_result?.result) ?? legacy.quoted_status_id_str ??
      postIdIn(legacy.quoted_status_permalink?.expanded) ?? null,
    repostOf: nestedId(legacy.retweeted_status_results?.result) ?? legacy.retweeted_status_results?.rest_id ??
      nestedId(legacy.retweeted_status_result?.result),
    isLong: note !== undefined,
    media: mediaOf(raw.media_entities2 ?? legacy.extended_entities?.media ?? legacy.entities?.media ?? []),
    card,
    poll,
    article: articleOf(raw),
    counts: {
      views: views === undefined ? null : Number(views),
      likes: favorite_count,
      replies: reply_count,
      reposts: retweet_count,
      quotes: quote_count,
      bookmarks: counts.bookmark_count ?? legacy.bookmark_count ?? 0
    },
    editIds: editIds.length > 1 ? editIds : [],
    communityNote: raw.birdwatch_pivot?.subtitle?.text ?? null,
    sensitive: legacy.possibly_sensitive ?? false
  })
  if (Result.isFailure(post)) return Result.fail(post.failure.message)
  return Result.succeed({
    post: XPost.make(post.success, { disableChecks: true }),
    state: raw.perspective === undefined && legacy.favorited === undefined ? null : {
      liked: perspective.favorited ?? false,
      bookmarked: perspective.bookmarked ?? false,
      reposted: perspective.retweeted ?? false
    },
    ...(fromAnalytics ? { unknownCounts: ["quotes"] as const } : {})
  })
}
