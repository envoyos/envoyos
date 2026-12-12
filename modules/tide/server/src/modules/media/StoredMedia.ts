import { NotFound } from "@envoyos/tide-domain/Errors"
import type { MediaId, UserId } from "@envoyos/tide-domain/Ids"
import { MediaLink, StorageUsage } from "@envoyos/tide-domain/media/StoredMedia"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import { and, count, eq, isNotNull, sum } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { storedMedia } from "./tables.ts"

/**
 * How long a stored image's link works: five minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const LINK_TTL = Duration.minutes(5)

// X serves a photo's original with `?name=orig`; a video's poster is a photo of its own.
const sourceOf = (media: XPost["media"][number]) => media.kind === "photo" ? `${media.url}?name=orig` : media.posterUrl

const extensionOf = (contentType: string) =>
  contentType.includes("png")
    ? "png"
    : contentType.includes("webp")
    ? "webp"
    : contentType.includes("gif")
    ? "gif"
    : "jpg"

/**
 * Images tide keeps itself: copies of the user's own posts' photos and video posters, made from X's servers into
 * object storage under `users/<userId>/posts/<postId>/<n>.<ext>` within the user's storage limit, and short-lived
 * links to them for their owner.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class StoredMedia extends Context.Service<StoredMedia, {
  /**
   * Copies `post`'s images not copied yet; stops when the user's stored bytes reach their limit (`limited`). A copy
   * X refuses (gone, an error) is skipped and logged.
   */
  readonly copyPost: (
    userId: UserId,
    post: XPost
  ) => Effect.Effect<{ readonly copied: number; readonly limited: boolean }>
  /** A five-minute link to one of the user's stored images. */
  readonly link: (userId: UserId, id: MediaId) => Effect.Effect<MediaLink, NotFound>
  /** How many bytes the user keeps in object storage. */
  readonly usage: (userId: UserId) => Effect.Effect<number>
  /** What the user keeps against their limit, split into draft images and copies of their own posts' images. */
  readonly usageOf: (userId: UserId) => Effect.Effect<StorageUsage>
}>()("@envoyos/tide-server/StoredMedia") {
  static readonly layer = Layer.effect(
    StoredMedia,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const http = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
      const { limits } = yield* AppConfig
      const owner = (userId: UserId) => userId as `user_${string}`

      const usage = Effect.fn("StoredMedia.usage")(function*(userId: UserId) {
        const [row] = yield* db.select({ bytes: sum(storedMedia.bytes) }).from(storedMedia)
          .where(eq(storedMedia.userId, owner(userId)))
        return Number(row?.bytes ?? 0)
      }, Effect.orDie)

      const copyPost = Effect.fn("StoredMedia.copyPost")(function*(userId: UserId, post: XPost) {
        const stored = yield* db.select({ n: storedMedia.n }).from(storedMedia)
          .where(and(eq(storedMedia.userId, owner(userId)), eq(storedMedia.xPostId, post.id))).pipe(Effect.orDie)
        const done = new Set(stored.map((row) => row.n))
        let used = yield* usage(userId)
        let copied = 0

        for (const [index, media] of post.media.entries()) {
          const n = index + 1
          if (done.has(n)) continue
          if (used >= limits.storageBytesPerUser) return { copied, limited: true }

          const source = sourceOf(media)
          const fetched = yield* http.get(source).pipe(
            Effect.flatMap((response) =>
              Effect.map(response.arrayBuffer, (body) => ({
                body: new Uint8Array(body),
                contentType: response.headers["content-type"] ?? "image/jpeg"
              }))
            ),
            Effect.option
          )
          if (fetched._tag === "None") {
            yield* Effect.logWarning("Couldn't copy a post's image from X", { postId: post.id, n })
            continue
          }
          const key = `users/${userId}/posts/${post.id}/${n}.${extensionOf(fetched.value.contentType)}`
          yield* storage.put(key, fetched.value).pipe(Effect.orDie)
          yield* db.insert(storedMedia).values({
            userId: owner(userId),
            id: typeid("media").toString() as `media_${string}`,
            source: "post",
            xPostId: post.id,
            n,
            key,
            contentType: fetched.value.contentType,
            bytes: fetched.value.body.length,
            width: media.width,
            height: media.height,
            sourceUrl: source,
            createdAt: yield* DateTime.now,
            confirmedAt: yield* DateTime.now
          }).onConflictDoNothing().pipe(Effect.orDie)
          used += fetched.value.body.length
          copied += 1
        }
        return { copied, limited: false }
      })

      const link = Effect.fn("StoredMedia.link")(function*(userId: UserId, id: MediaId) {
        const [row] = yield* db.select({ key: storedMedia.key }).from(storedMedia)
          .where(and(
            eq(storedMedia.userId, owner(userId)),
            eq(storedMedia.id, id as `media_${string}`),
            // A draft image is shown once its upload is confirmed.
            isNotNull(storedMedia.confirmedAt)
          )).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "media", id })
        const url = yield* storage.signedDownloadUrl(row.key, Duration.toSeconds(LINK_TTL)).pipe(Effect.orDie)
        return new MediaLink({ url, expiresAt: DateTime.addDuration(yield* DateTime.now, LINK_TTL) })
      })

      const usageOf = Effect.fn("StoredMedia.usageOf")(function*(userId: UserId) {
        const rows = yield* db.select({ source: storedMedia.source, count: count(), bytes: sum(storedMedia.bytes) })
          .from(storedMedia).where(eq(storedMedia.userId, owner(userId))).groupBy(storedMedia.source)
        const of = (source: "post" | "draft") => {
          const row = rows.find((each) => each.source === source)
          return { count: row?.count ?? 0, bytes: Number(row?.bytes ?? 0) }
        }
        const drafts = of("draft")
        const posts = of("post")
        return new StorageUsage({
          // Screenshots given to Ask count too.
          usedBytes: rows.reduce((total, row) => total + Number(row.bytes ?? 0), 0),
          limitBytes: limits.storageBytesPerUser,
          drafts,
          posts
        })
      }, Effect.orDie)

      return StoredMedia.of({ copyPost, link, usage, usageOf })
    })
  )
}
