import { MediaUpload } from "@envoyos/tide-domain/api/SuggestionsApi"
import { Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { MediaId, SuggestionId, UserId } from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { DRAFT_MEDIA, DRAFT_MEDIA_COUNT, withMedia, withoutMedia } from "@envoyos/tide-domain/suggestions/Draft"
import { isOpen } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { and, count, eq, inArray, isNotNull, isNull, lt, or } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { typeid } from "typeid-js"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage, StorageError } from "../../platform/storage/ObjectStorage.ts"
import { imageSize } from "../media/ImageSize.ts"
import { StoredMedia } from "../media/StoredMedia.ts"
import { storedMedia } from "../media/tables.ts"
import { owned, SuggestionMoves } from "./SuggestionMoves.ts"
import { suggestions } from "./tables.ts"

/** An upload link lasts five minutes; an upload never confirmed is forgotten after an hour. */
const UPLOAD_TTL = Duration.minutes(5)
const PENDING_TTL = Duration.hours(1)
/**
 * Draft images are kept this long after their suggestion closed: a week when skipped, expired or withdrawn, 90 days
 * when posted.
 */
const KEPT_CLOSED = Duration.days(7)
const KEPT_POSTED = Duration.days(90)

const EXTENSION = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as const

type DraftType = keyof typeof DRAFT_MEDIA

/**
 * Images for a draft, uploaded by the browser or agent straight to storage, never through the server: a five-minute
 * upload link for an image of X's types and sizes (at most four a suggestion, within the user's storage), then a
 * confirm that checks the file is what it said (type, size), reads its dimensions and writes it into a draft: the
 * author's while it is their proposal the owner hasn't edited, else the owner's version. A sweep deletes images of
 * closed drafts after a while, of suggestions gone, and uploads never confirmed.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class SuggestionMedia extends Context.Service<SuggestionMedia, {
  readonly upload: (
    userId: UserId,
    id: SuggestionId,
    file: { readonly contentType: DraftType; readonly bytes: number }
  ) => Effect.Effect<MediaUpload, NotFound | Conflict | InvalidRequest>
  /** Confirms an upload into the draft, at a thread's part `part` (the first when left out). */
  readonly confirm: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    mediaId: MediaId,
    part: number
  ) => Effect.Effect<Suggestion, NotFound | InvalidRequest>
  /** Deletes an image, and takes it out of both drafts. */
  readonly remove: (userId: UserId, id: SuggestionId, mediaId: MediaId) => Effect.Effect<void, NotFound>
  /** Deletes what is no longer kept, for every user: the cleanup cron. Returns how many images. */
  readonly sweep: Effect.Effect<number>
}>()("@envoyos/tide-server/SuggestionMedia") {
  static readonly layer = Layer.effect(
    SuggestionMedia,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const stored = yield* StoredMedia
      const { limits } = yield* AppConfig
      const { move } = yield* SuggestionMoves
      const owner = (userId: UserId) => userId as `user_${string}`

      const suggestionOf = Effect.fnUntraced(function*(userId: UserId, id: SuggestionId) {
        const [row] = yield* db.select().from(suggestions).where(owned(userId, id)).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "suggestion", id })
        return row
      })

      const mediaOf = Effect.fnUntraced(function*(userId: UserId, id: SuggestionId, mediaId: MediaId) {
        const [row] = yield* db.select().from(storedMedia).where(and(
          eq(storedMedia.userId, owner(userId)),
          eq(storedMedia.id, mediaId as `media_${string}`),
          eq(storedMedia.suggestionId, id as `suggestion_${string}`)
        )).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "media", id: mediaId })
        return row
      })

      const upload = Effect.fn("SuggestionMedia.upload")(function*(
        userId: UserId,
        id: SuggestionId,
        file: { readonly contentType: DraftType; readonly bytes: number }
      ) {
        const suggestion = yield* suggestionOf(userId, id)
        if (!isOpen(suggestion.status)) return yield* new Conflict({ reason: "statusNotAllowed" })
        if (file.bytes <= 0 || file.bytes > DRAFT_MEDIA[file.contentType]) {
          return yield* new InvalidRequest({ field: "bytes", problem: "outOfRange" })
        }
        const [held] = yield* db.select({ n: count() }).from(storedMedia).where(
          and(eq(storedMedia.userId, owner(userId)), eq(storedMedia.suggestionId, id as `suggestion_${string}`))
        ).pipe(Effect.orDie)
        if ((held?.n ?? 0) >= DRAFT_MEDIA_COUNT) return yield* new Conflict({ reason: "mediaLimit" })
        if ((yield* stored.usage(userId)) + file.bytes > limits.storageBytesPerUser) {
          return yield* new Conflict({ reason: "storageFull" })
        }

        // Pending until confirmed; its declared size counts towards the limit meanwhile.
        const mediaId = typeid("media").toString() as `media_${string}`
        const key = `users/${userId}/suggestions/${id}/${mediaId}.${EXTENSION[file.contentType]}`
        const now = yield* DateTime.now
        const url = yield* db.transaction((tx) => Effect.gen(function*() {
          yield* tx.insert(storedMedia).values({
            userId: owner(userId),
            id: mediaId,
            source: "draft",
            xPostId: null,
            n: null,
            suggestionId: id as `suggestion_${string}`,
            key,
            contentType: file.contentType,
            bytes: file.bytes,
            width: null,
            height: null,
            sourceUrl: null,
            createdAt: now,
            confirmedAt: null
          }).pipe(Effect.orDie)
          return yield* storage.signedUploadUrl(key, file.contentType, Duration.toSeconds(UPLOAD_TTL), file.bytes)
        })).pipe(Effect.catch((cause) =>
          cause instanceof StorageError && cause.operation === "quota"
            ? Effect.fail(new Conflict({ reason: "storageFull" }))
            : Effect.die(cause)
        ))
        return new MediaUpload({ mediaId: mediaId as MediaId, url, expiresAt: DateTime.addDuration(now, UPLOAD_TTL) })
      })

      const forget = Effect.fnUntraced(function*(userId: UserId, row: { readonly id: string; readonly key: string }) {
        yield* storage.delete(row.key).pipe(Effect.orDie)
        yield* db.delete(storedMedia).where(
          and(eq(storedMedia.userId, owner(userId)), eq(storedMedia.id, row.id as `media_${string}`))
        ).pipe(Effect.orDie)
      })

      const confirm = Effect.fn("SuggestionMedia.confirm")(
        function*(userId: UserId, by: Origin, id: SuggestionId, mediaId: MediaId, part: number) {
          const suggestion = yield* suggestionOf(userId, id)
          const row = yield* mediaOf(userId, id, mediaId)
          // Replies, articles and video ideas hold no images; a thread only on the parts it has.
          if (withMedia(suggestion.draft, mediaId as MediaId, part) === undefined) {
            return yield* new InvalidRequest({ field: "mediaId", problem: "notAllowed" })
          }

          if (row.confirmedAt === null) {
            const head = yield* storage.head(row.key + ".pending").pipe(Effect.orDie)
            if (Option.isNone(head)) return yield* new InvalidRequest({ field: "media", problem: "missing" })

            // The file itself must be the image it was announced as, within X's size for that type.
            const object = yield* storage.get(row.key + ".pending").pipe(Effect.orDie)
            const size = Option.isSome(object) ? imageSize(object.value.body.subarray(0, 64 * 1024)) : undefined
            const announced = row.contentType as DraftType
            if (
              Option.isNone(object) || object.value.body.length !== row.bytes || size === undefined ||
              size.contentType !== announced || head.value.bytes > DRAFT_MEDIA[announced]
            ) {
              yield* forget(userId, row)
              return yield* new InvalidRequest({ field: "media", problem: "invalid" })
            }
            yield* storage.confirmUpload(row.key, { body: object.value.body, contentType: announced }).pipe(
              Effect.orDie
            )
            yield* db.update(storedMedia).set({
              bytes: object.value.body.length,
              width: size.width,
              height: size.height,
              confirmedAt: yield* DateTime.now
            }).where(and(eq(storedMedia.userId, owner(userId)), eq(storedMedia.id, mediaId as `media_${string}`))).pipe(
              Effect.orDie
            )
          }

          return yield* move(userId, by, id, {
            to: (current) => current.status,
            allowed: () => true,
            // The author adds to its own untouched proposal; anyone else's image is the owner's version.
            changes: (current) =>
              by.kind !== "owner" && current.status === "proposed" && current.yourDraft === null
                ? { draft: withMedia(current.draft, mediaId, part) ?? current.draft }
                : { yourDraft: withMedia(current.yourDraft ?? current.draft, mediaId, part) ?? current.yourDraft },
            event: () => undefined
          }).pipe(Effect.catchTag("Conflict", Effect.die))
        }
      )

      const remove = Effect.fn("SuggestionMedia.remove")(function*(userId: UserId, id: SuggestionId, mediaId: MediaId) {
        const suggestion = yield* suggestionOf(userId, id)
        yield* forget(userId, yield* mediaOf(userId, id, mediaId))
        yield* db.update(suggestions).set({
          draft: withoutMedia(suggestion.draft, mediaId),
          yourDraft: suggestion.yourDraft === null ? null : withoutMedia(suggestion.yourDraft, mediaId)
        }).where(owned(userId, id)).pipe(Effect.orDie)
      })

      const sweep = Effect.gen(function*() {
        const now = yield* DateTime.now
        const ago = (duration: Duration.Duration) => DateTime.subtractDuration(now, duration)
        const rows = yield* db.select({ userId: storedMedia.userId, id: storedMedia.id, key: storedMedia.key }).from(
          storedMedia
        )
          .leftJoin(
            suggestions,
            and(eq(suggestions.userId, storedMedia.userId), eq(suggestions.id, storedMedia.suggestionId))
          )
          .where(and(
            inArray(storedMedia.source, ["draft", "screenshot"]),
            or(
              and(isNull(storedMedia.confirmedAt), lt(storedMedia.createdAt, ago(PENDING_TTL))),
              // A draft's image whose suggestion is gone (deleted with every suggestion in phase 03's migration).
              and(eq(storedMedia.source, "draft"), isNotNull(storedMedia.confirmedAt), isNull(suggestions.id)),
              and(
                inArray(suggestions.status, ["skipped", "expired", "withdrawn"]),
                lt(suggestions.updatedAt, ago(KEPT_CLOSED))
              ),
              and(eq(suggestions.status, "posted"), lt(suggestions.updatedAt, ago(KEPT_POSTED)))
            )
          )).pipe(Effect.orDie)
        for (const row of rows) yield* forget(row.userId as UserId, row)
        return rows.length
      }).pipe(Effect.withSpan("SuggestionMedia.sweep"))

      return SuggestionMedia.of({ upload, confirm, remove, sweep })
    })
  )
}
