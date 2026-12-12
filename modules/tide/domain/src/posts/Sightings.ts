/**
 * A post seen again: X sends the same post fuller in one place than another (a notification's post has no long text,
 * media sizes or conversation, an analytics page's no quotes), so a slimmer sighting never erases what a fuller one
 * showed, while counts and what can change take the latest.
 *
 * @since 0.0.1
 */
import { type XCounts, type XMedia, XPost } from "../x/XPost.ts"

// A medium as the newer sighting has it, its size, poster, length, variants and alt text filled from the older one
// where the newer left them out.
const mergeMedia = (older: XMedia | undefined, newer: XMedia): XMedia => {
  if (older === undefined || older.kind !== newer.kind) return newer
  const sized = newer.width === 0 || newer.height === 0 ? { width: older.width, height: older.height } : {}
  const alt = newer.altText ?? older.altText
  if (newer.kind === "photo" || older.kind === "photo") return { ...newer, ...sized, altText: alt } as XMedia
  return {
    ...newer,
    ...sized,
    altText: alt,
    posterUrl: newer.posterUrl === "" ? older.posterUrl : newer.posterUrl,
    durationMs: newer.durationMs ?? older.durationMs,
    variants: newer.variants.length === 0 ? older.variants : newer.variants
  }
}

/**
 * The post as known after `older` and then `newer` were seen. The newer sighting's counts win, except those it didn't
 * know (`unknownCounts`, and views it didn't have); its text, media, conversation, reply, quote, repost, card, poll,
 * article, language, edits and community note fill in only from the older one where it has none: a long post's full
 * text stays when a slim sighting carries only its first part.
 *
 * **Example** (A notification's slim copy of a long post)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as DateTime from "effect/DateTime"
 * import { mergeSightings } from "@envoyos/tide-domain/posts/Sightings"
 * import { XPost } from "@envoyos/tide-domain/x/XPost"
 *
 * const long = XPost.make({
 *   id: "1" as XPost["id"], authorId: "2" as XPost["authorId"], text: "a long post, all of it",
 *   displayRange: [0, 22], entities: { urls: [], mentions: [], hashtags: [], cashtags: [] }, lang: "en",
 *   createdAt: DateTime.makeUnsafe(0), conversationId: "1" as XPost["id"], replyTo: null, quoteOf: null,
 *   repostOf: null, isLong: true, media: [], card: null, poll: null, article: null,
 *   counts: { views: 10, likes: 1, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 }, editIds: [],
 *   communityNote: null, sensitive: false
 * })
 * const slim = XPost.make({ ...long, text: "a long post", isLong: false, conversationId: null, counts: { ...long.counts, likes: 2 } })
 * const merged = mergeSightings(long, slim)
 * assert.deepStrictEqual([merged.text, merged.conversationId, merged.counts.likes], ["a long post, all of it", "1", 2])
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const mergeSightings = (
  older: XPost,
  newer: XPost,
  unknownCounts: ReadonlyArray<keyof XCounts> = []
): XPost => {
  const keepLongText = older.isLong && !newer.isLong
  const keepEntities = !keepLongText && newer.text === older.text &&
    Object.values(newer.entities).every((list) => list.length === 0)
  const counts = {
    ...newer.counts,
    ...Object.fromEntries(unknownCounts.map((key) => [key, older.counts[key]])),
    views: unknownCounts.includes("views") ? older.counts.views : newer.counts.views ?? older.counts.views
  }
  const media = newer.media.length === 0
    ? older.media
    : newer.media.map((each) => mergeMedia(older.media.find((candidate) => candidate.mediaKey === each.mediaKey), each))

  return XPost.make(
    {
      ...newer,
      ...(keepLongText
        ? { text: older.text, displayRange: older.displayRange, entities: older.entities, isLong: true }
        : keepEntities
        ? { entities: older.entities }
        : {}),
      lang: newer.lang ?? older.lang,
      conversationId: newer.conversationId ?? older.conversationId,
      replyTo: newer.replyTo === null ? older.replyTo : {
        postId: newer.replyTo.postId,
        userId: newer.replyTo.userId ?? older.replyTo?.userId ?? null,
        handle: newer.replyTo.handle ?? older.replyTo?.handle ?? null
      },
      quoteOf: newer.quoteOf ?? older.quoteOf,
      repostOf: newer.repostOf ?? older.repostOf,
      media,
      card: newer.card ?? older.card,
      poll: newer.poll ?? older.poll,
      article: newer.article === null
        ? older.article
        : older.article === null
        ? newer.article
        : {
          ...newer.article,
          previewText: newer.article.previewText ?? older.article.previewText,
          coverUrl: newer.article.coverUrl ?? older.article.coverUrl,
          publishedAt: newer.article.publishedAt ?? older.article.publishedAt,
          text: newer.article.text ?? older.article.text
        },
      counts,
      editIds: newer.editIds.length >= older.editIds.length ? newer.editIds : older.editIds,
      communityNote: newer.communityNote ?? older.communityNote
    },
    { disableChecks: true }
  )
}
