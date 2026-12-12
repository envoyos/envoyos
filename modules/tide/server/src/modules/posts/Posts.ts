import { changesOf } from "@envoyos/tide-domain/capture/ChangeHistory"
import type { AccountId, CaptureId, UserId } from "@envoyos/tide-domain/Ids"
import { mergeSightings } from "@envoyos/tide-domain/posts/Sightings"
import type { XPost, XPostState } from "@envoyos/tide-domain/x/XPost"
import { PARSER_VERSION } from "@envoyos/tide-x/ParserVersion"
import type { FeedEntry } from "@envoyos/tide-x/Responses"
import { and, eq, inArray, isNull, min, sql } from "drizzle-orm"
import { chunksOf, groupBy } from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Executor } from "../../platform/db/Database.ts"
import { actions } from "../activity/tables.ts"
import { postMetrics, posts, postStates, sightings } from "./tables.ts"

/**
 * A post as a capture showed it, at `seenAt`; `unknownCounts` are counts the capture didn't hold (set to 0).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SeenPost {
  readonly post: XPost
  readonly seenAt: DateTime.Utc
  readonly unknownCounts?: ReadonlyArray<keyof XPost["counts"]> | undefined
}

/**
 * A post a feed served to one of the user's accounts, in the capture's response `record`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ServedPost {
  readonly accountId: AccountId
  readonly captureId: CaptureId
  readonly record: number
  readonly surface: string
  readonly entry: FeedEntry
  readonly servedAt: DateTime.Utc
}

/**
 * What one of the user's accounts had done to a post, as of `seenAt`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PostStateSeen {
  readonly accountId: AccountId
  readonly xPostId: string
  readonly state: XPostState
  readonly seenAt: DateTime.Utc
}

// Postgres takes at most 65,535 parameters a statement: rows go in chunks well under that.
const CHUNK = 500

const sameCounts = (a: XPost["counts"], b: XPost["counts"]) =>
  a.views === b.views && a.likes === b.likes && a.replies === b.replies && a.reposts === b.reposts &&
  a.quotes === b.quotes && a.bookmarks === b.bookmarks

/**
 * The posts a user's captures held, written from parsed captures: each post as known from every sighting (the latest
 * sighting's counts and what can change, a slimmer sighting never erasing what a fuller one showed: `mergeSightings`),
 * its counts' history, where feeds served it and what the user's accounts had done to it. Every write is idempotent and
 * independent of the order captures are parsed in: re-parsing a capture changes nothing it already wrote, and a late
 * capture older than what is stored lands in its place.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Posts extends Context.Service<Posts, {
  /** Upserts the posts (merged with what was stored, in time order) and keeps their counts' history of changes. */
  readonly save: (executor: Executor, userId: UserId, seen: ReadonlyArray<SeenPost>) => Effect.Effect<void>
  readonly serve: (executor: Executor, userId: UserId, served: ReadonlyArray<ServedPost>) => Effect.Effect<void>
  /**
   * Marks deleted the posts among `ids` that an account's `deletePost` action names, at the earliest such action, and
   * returns those newly marked. Called with every post a capture saved and every post it saw deleted, so a deletion
   * seen before or after its post lands either way.
   */
  readonly deleted: (executor: Executor, userId: UserId, ids: ReadonlyArray<string>) => Effect.Effect<Array<string>>
  readonly states: (executor: Executor, userId: UserId, states: ReadonlyArray<PostStateSeen>) => Effect.Effect<void>
}>()("@envoyos/tide-server/Posts") {
  static readonly layer = Layer.succeed(
    Posts,
    Posts.of({
      save: Effect.fn("Posts.save")(function*(executor: Executor, userId: UserId, seen: ReadonlyArray<SeenPost>) {
        if (seen.length === 0) return
        const owner = userId as `user_${string}`
        const byPost = groupBy(
          [...seen].sort((a, b) => a.seenAt.epochMilliseconds - b.seenAt.epochMilliseconds),
          (entry) => entry.post.id
        )

        // What is stored of these posts, locked so two captures of the user merge one after the other.
        const ids = Object.keys(byPost)
        const stored = new Map<
          string,
          { readonly post: XPost; readonly firstSeenAt: DateTime.Utc; readonly lastSeenAt: DateTime.Utc }
        >()
        for (const chunk of chunksOf(ids, CHUNK)) {
          const rows = yield* executor.select({
            xPostId: posts.xPostId,
            post: posts.post,
            firstSeenAt: posts.firstSeenAt,
            lastSeenAt: posts.lastSeenAt
          }).from(posts)
            .where(and(eq(posts.userId, owner), inArray(posts.xPostId, chunk))).for("update")
          for (const row of rows) stored.set(row.xPostId, row)
        }

        // Each post once: every sighting merged in time order, the stored post in its place among them.
        const merged = Object.entries(byPost).map(([id, group]) => {
          const before = stored.get(id)
          const timeline = [
            ...(before === undefined ? [] : [{ post: before.post, seenAt: before.lastSeenAt, unknownCounts: [] }]),
            ...group
          ].sort((a, b) => a.seenAt.epochMilliseconds - b.seenAt.epochMilliseconds)
          const post = timeline.slice(1).reduce(
            (known, next) => mergeSightings(known, next.post, next.unknownCounts ?? []),
            timeline[0]!.post
          )
          const seen = [
            ...group.map((entry) => entry.seenAt),
            ...(before === undefined ? [] : [before.firstSeenAt, before.lastSeenAt])
          ]
          return {
            userId: owner,
            xPostId: id,
            authorXUserId: post.authorId,
            post,
            text: post.text,
            createdAt: post.createdAt,
            firstSeenAt: seen.reduce((a, b) => DateTime.min(a, b)),
            lastSeenAt: seen.reduce((a, b) => DateTime.max(a, b)),
            parserVersion: PARSER_VERSION
          }
        })
        for (const chunk of chunksOf(merged, CHUNK)) {
          yield* executor.insert(posts).values(chunk).onConflictDoUpdate({
            target: [posts.userId, posts.xPostId],
            set: {
              authorXUserId: sql`excluded.author_x_user_id`,
              post: sql`excluded.post`,
              text: sql`excluded.text`,
              createdAt: sql`excluded.created_at`,
              firstSeenAt: sql`excluded.first_seen_at`,
              lastSeenAt: sql`excluded.last_seen_at`,
              parserVersion: sql`excluded.parser_version`
            }
          })
        }

        // The counts' history: a row wherever they differ from the ones before them in time, wherever that is.
        const history = new Map<string, Array<{ at: number; value: XPost["counts"] }>>()
        for (const chunk of chunksOf(ids, CHUNK)) {
          const rows = yield* executor.select().from(postMetrics)
            .where(and(eq(postMetrics.userId, owner), inArray(postMetrics.xPostId, chunk)))
          for (const row of rows) {
            const list = history.get(row.xPostId) ?? []
            list.push({
              at: row.capturedAt.epochMilliseconds,
              value: {
                views: row.views,
                likes: row.likes,
                replies: row.replies,
                reposts: row.reposts,
                quotes: row.quotes,
                bookmarks: row.bookmarks
              }
            })
            history.set(row.xPostId, list)
          }
        }
        for (const [id, group] of Object.entries(byPost)) {
          const changes = changesOf(
            history.get(id) ?? [],
            group.map((entry) => ({
              at: entry.seenAt.epochMilliseconds,
              value: entry.post.counts,
              // Views a sighting didn't show aren't views it saw drop to nothing.
              unknown: [...(entry.unknownCounts ?? []), ...(entry.post.counts.views === null ? ["views" as const] : [])]
            })),
            sameCounts
          )
          if (changes.remove.length > 0) {
            yield* executor.delete(postMetrics).where(and(
              eq(postMetrics.userId, owner),
              eq(postMetrics.xPostId, id),
              inArray(postMetrics.capturedAt, changes.remove.map((at) => DateTime.makeUnsafe(at)))
            ))
          }
          if (changes.insert.length > 0) {
            yield* executor.insert(postMetrics).values(
              changes.insert.map((point) => ({
                userId: owner,
                xPostId: id,
                capturedAt: DateTime.makeUnsafe(point.at),
                ...point.value
              }))
            ).onConflictDoNothing()
          }
        }
      }, Effect.orDie),

      serve: Effect.fn("Posts.serve")(function*(executor: Executor, userId: UserId, served: ReadonlyArray<ServedPost>) {
        for (const chunk of chunksOf(served, CHUNK)) {
          yield* executor.insert(sightings).values(chunk.map((sighting) => ({
            userId: userId as `user_${string}`,
            accountId: sighting.accountId as `account_${string}`,
            captureId: sighting.captureId as `capture_${string}`,
            record: sighting.record,
            xPostId: sighting.entry.postId,
            surface: sighting.surface,
            position: sighting.entry.position,
            promoted: sighting.entry.promoted,
            socialContext: sighting.entry.socialContext,
            servedAt: sighting.servedAt
          }))).onConflictDoNothing()
        }
      }, Effect.orDie),

      deleted: Effect.fn("Posts.deleted")(function*(executor: Executor, userId: UserId, ids: ReadonlyArray<string>) {
        if (ids.length === 0) return []
        const owner = userId as `user_${string}`
        const marked: Array<string> = []
        for (const chunk of chunksOf([...new Set(ids)], CHUNK)) {
          const gone = executor.select({ xPostId: actions.xPostId, at: min(actions.at).as("at") }).from(actions).where(
            and(eq(actions.userId, owner), eq(actions.kind, "deletePost"), inArray(actions.xPostId, chunk))
          ).groupBy(actions.xPostId).as("gone")
          const rows = yield* executor.update(posts).set({ deletedAt: sql`${gone.at}` }).from(gone).where(and(
            eq(posts.userId, owner),
            eq(posts.xPostId, gone.xPostId),
            isNull(posts.deletedAt)
          )).returning({ xPostId: posts.xPostId })
          marked.push(...rows.map((row) => row.xPostId))
        }
        return marked
      }, Effect.orDie),

      states: Effect.fn("Posts.states")(
        function*(executor: Executor, userId: UserId, states: ReadonlyArray<PostStateSeen>) {
          // The latest per account and post: one statement can't upsert a row twice.
          const latest = new Map<string, PostStateSeen>()
          for (const state of states) {
            const key = `${state.accountId}:${state.xPostId}`
            const before = latest.get(key)
            if (before === undefined || before.seenAt.epochMilliseconds <= state.seenAt.epochMilliseconds) {
              latest.set(key, state)
            }
          }
          for (const chunk of chunksOf([...latest.values()], CHUNK)) {
            yield* executor.insert(postStates).values(chunk.map((state) => ({
              userId: userId as `user_${string}`,
              accountId: state.accountId as `account_${string}`,
              xPostId: state.xPostId,
              ...state.state,
              updatedAt: state.seenAt
            }))).onConflictDoUpdate({
              target: [postStates.userId, postStates.accountId, postStates.xPostId],
              set: {
                liked: sql`excluded.liked`,
                bookmarked: sql`excluded.bookmarked`,
                reposted: sql`excluded.reposted`,
                updatedAt: sql`excluded.updated_at`,
                parserVersion: sql`excluded.parser_version`
              },
              setWhere: sql`excluded.updated_at >= ${postStates.updatedAt}`
            })
          }
        },
        Effect.orDie
      )
    })
  )
}
