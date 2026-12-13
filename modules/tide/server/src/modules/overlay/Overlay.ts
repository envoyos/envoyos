import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { AccountId, SuggestionId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import {
  OVERLAY_ANGLE_CHARS,
  OVERLAY_MAX_IDS,
  OverlayAccount,
  OverlayAnswer,
  OverlayPerson,
  OverlayPost
} from "@envoyos/tide-domain/overlay/Overlay"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft, isOpen, OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { people, peopleStats } from "../people/tables.ts"
import { PostCards } from "../posts/PostCards.ts"
import { suggestions } from "../suggestions/tables.ts"

// A comma-separated query value as its items: trimmed, empty ones dropped, each once.
const itemsOf = (value: string | undefined): ReadonlyArray<string> =>
  value === undefined ? [] : [...new Set(value.split(",").map((item) => item.trim()).filter((item) => item !== ""))]

/**
 * What the extension shows inside X for the posts and authors in view: one read of the open suggestions answering
 * those posts and the ones posted as them, one of the people by handle, then their standing in memory and whom they
 * wait on. Only what the user's data holds comes back.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Overlay extends Context.Service<Overlay, {
  /** `postIds` and `handles` as the query sends them, comma-separated; more than 50 of either is `InvalidRequest`. */
  readonly read: (userId: UserId, query: {
    readonly postIds?: string | undefined
    readonly handles?: string | undefined
  }) => Effect.Effect<OverlayAnswer, InvalidRequest>
}>()("@envoyos/tide-server/Overlay") {
  static readonly layer = Layer.effect(
    Overlay,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const cards = yield* PostCards
      const memory = yield* MemoryReads

      const read = Effect.fn("Overlay.read")(function*(userId: UserId, query: {
        readonly postIds?: string | undefined
        readonly handles?: string | undefined
      }) {
        const postIds = itemsOf(query.postIds).filter((id) => /^[0-9]{1,20}$/.test(id))
        const handles = itemsOf(query.handles).map((handle) => handle.replace(/^@/, "").toLowerCase())
        if (postIds.length > OVERLAY_MAX_IDS) {
          return yield* new InvalidRequest({ field: "postIds", problem: "outOfRange" })
        }
        if (handles.length > OVERLAY_MAX_IDS) {
          return yield* new InvalidRequest({ field: "handles", problem: "outOfRange" })
        }
        const owner = userId as `user_${string}`

        const mine = yield* accounts.list(userId)
        const profiles = yield* cards.people(userId, mine.flatMap((a) => a.xUserId ? [a.xUserId] : []))
        const rows = postIds.length === 0 ? [] : yield* db.select({
          id: suggestions.id,
          accountId: suggestions.accountId,
          kind: suggestions.kind,
          status: suggestions.status,
          priority: suggestions.priority,
          draft: suggestions.draft,
          yourDraft: suggestions.yourDraft,
          expiresAt: suggestions.expiresAt,
          targetPostId: suggestions.targetPostId,
          postedPostId: suggestions.postedPostId
        }).from(suggestions).where(and(
          eq(suggestions.userId, owner),
          or(
            and(
              inArray(suggestions.targetPostId, [...postIds]),
              inArray(suggestions.status, [...OpenStatus.literals])
            ),
            inArray(suggestions.postedPostId, [...postIds])
          )
        )).pipe(Effect.orDie)

        const posts = postIds.flatMap((postId) => {
          const open = rows.find((row) => row.targetPostId === postId && isOpen(row.status))
          const posted = rows.find((row) => row.postedPostId === postId)
          if (open === undefined && posted === undefined) return []
          const angle = open === undefined ? "" : textOf(effectiveDraft(open)).split("\n")[0]!
          return [
            new OverlayPost({
              postId: postId as XPostId,
              open: open === undefined ? null : {
                suggestionId: open.id as SuggestionId,
                accountId: open.accountId as AccountId,
                kind: open.kind,
                angle: angle.length > OVERLAY_ANGLE_CHARS ? `${angle.slice(0, OVERLAY_ANGLE_CHARS - 1)}…` : angle,
                priority: open.priority,
                expiresAt: open.expiresAt
              },
              posted: posted === undefined ?
                null :
                { suggestionId: posted.id as SuggestionId, accountId: posted.accountId as AccountId }
            })
          ]
        })

        const found = handles.length === 0 ? [] : yield* db.select({ xUserId: people.xUserId, handle: people.handle })
          .from(people).where(and(
            eq(people.userId, owner),
            inArray(sql<string>`lower(${people.handle})`, [...handles])
          )).pipe(Effect.orDie)
        const xUserIds = found.map((person) => person.xUserId)
        const [standings, waiting] = yield* Effect.all([
          memory.standings(userId, xUserIds),
          xUserIds.length === 0 ? Effect.succeed([]) : db.select({
            xUserId: peopleStats.xUserId,
            accountId: peopleStats.accountId,
            since: peopleStats.waitingSince
          }).from(peopleStats).where(and(
            eq(peopleStats.userId, owner),
            inArray(peopleStats.xUserId, xUserIds),
            isNotNull(peopleStats.waitingSince)
          )).pipe(Effect.orDie)
        ], { concurrency: 2 })

        const peopleKnown = found.flatMap((person) => {
          const standing = standings.get(person.xUserId) ?? { circle: null, reply: null }
          const waits = waiting.filter((row) => row.xUserId === person.xUserId)
          if (standing.circle === null && standing.reply === null && waits.length === 0) return []
          return [
            new OverlayPerson({
              handle: person.handle,
              xUserId: person.xUserId as XUserId,
              ...standing,
              waiting: waits.map((row) => ({ accountId: row.accountId as AccountId, since: row.since! }))
            })
          ]
        })

        return new OverlayAnswer({
          accounts: mine.map(({ id, handle, colour, xUserId }) => {
            const avatarUrl = xUserId ? profiles.get(xUserId)?.avatarUrl : null
            return new OverlayAccount({
              id,
              handle,
              colour,
              ...(avatarUrl?.startsWith("https://pbs.twimg.com/profile_images/") ? { avatarUrl } : {})
            })
          }),
          posts,
          people: peopleKnown
        })
      })

      return Overlay.of({ read })
    })
  )
}
