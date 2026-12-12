import { MemoryChange } from "@envoyos/tide-domain/api/MemoryApi"
import type { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { type AccountBrief, briefOf } from "@envoyos/tide-domain/memory/Memory"
import type { PersonStanding } from "@envoyos/tide-domain/people/Person"
import { and, count, desc, eq, inArray, isNull, max, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { fromString, toUUID } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { before, cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { toEvent } from "./MemoryRows.ts"
import { memory, memoryEvents } from "./tables.ts"

/**
 * What other modules read from memory, without its writes: an account's brief decoded field by field, where people
 * stand with the owner, which posts are remembered, and the history of every change.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class MemoryReads extends Context.Service<MemoryReads, {
  /** The account's active brief; absent fields are null, pillars and avoid empty. */
  readonly brief: (userId: UserId, account: AccountId) => Effect.Effect<AccountBrief>
  /**
   * Each person's circle (the newest, when several) and reply rule, from active entries with no account and, with
   * `account`, that account's. People with neither are left out.
   */
  readonly standings: (
    userId: UserId,
    xUserIds: ReadonlyArray<string>,
    account?: AccountId | undefined
  ) => Effect.Effect<ReadonlyMap<string, PersonStanding>>
  /** Every post with active memory: how many entries, and when the newest changed. */
  readonly postsRemembered: (
    userId: UserId
  ) => Effect.Effect<ReadonlyMap<string, { readonly count: number; readonly updatedAt: DateTime.Utc }>>
  /**
   * Every change to memory, newest first; with `account`, only that account's entries. Read below `Accounts`, so an
   * account that isn't the user's lists nothing rather than `NotFound`.
   */
  readonly history: (userId: UserId, query: {
    readonly account?: AccountId | undefined
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<Page<MemoryChange>, InvalidRequest>
}>()("@envoyos/tide-server/MemoryReads") {
  static readonly layer = Layer.effect(
    MemoryReads,
    Effect.gen(function*() {
      const db = yield* Database
      const mine = (userId: UserId) => eq(memory.userId, userId as `user_${string}`)

      const brief = Effect.fn("MemoryReads.brief")(function*(userId: UserId, account: AccountId) {
        const rows = yield* db.select().from(memory).where(and(
          mine(userId),
          eq(memory.accountId, account as `account_${string}`),
          eq(memory.kind, "brief"),
          eq(memory.status, "active")
        )).pipe(Effect.orDie)
        return briefOf(rows)
      })

      const standings = Effect.fn("MemoryReads.standings")(function*(
        userId: UserId,
        xUserIds: ReadonlyArray<string>,
        account?: AccountId | undefined
      ) {
        if (xUserIds.length === 0) return new Map<string, PersonStanding>()
        const rows = yield* db.select({ xUserId: memory.xUserId, data: memory.data }).from(memory).where(and(
          mine(userId),
          eq(memory.scope, "person"),
          eq(memory.status, "active"),
          inArray(memory.field, ["circle", "reply"]),
          inArray(memory.xUserId, [...xUserIds]),
          account === undefined
            ? isNull(memory.accountId)
            : or(isNull(memory.accountId), eq(memory.accountId, account as `account_${string}`))
        )).orderBy(desc(memory.updatedAt)).pipe(Effect.orDie)

        const found = new Map<string, PersonStanding>()
        for (const row of rows) {
          if (row.xUserId === null || row.data === null) continue
          const standing = found.get(row.xUserId) ?? { circle: null, reply: null }
          // Newest first: the first circle and reply rule seen win.
          if (row.data._tag === "circle" && standing.circle === null) {
            found.set(row.xUserId, { ...standing, circle: row.data.name })
          }
          if (row.data._tag === "reply" && standing.reply === null) {
            found.set(row.xUserId, { ...standing, reply: row.data.rule })
          }
        }
        return found
      })

      const postsRemembered = Effect.fn("MemoryReads.postsRemembered")(function*(userId: UserId) {
        const rows = yield* db.select({ postId: memory.postId, count: count(), updatedAt: max(memory.updatedAt) })
          .from(memory).where(and(mine(userId), eq(memory.scope, "post"), eq(memory.status, "active")))
          .groupBy(memory.postId).pipe(Effect.orDie)
        return new Map(rows.flatMap((row) =>
          row.postId === null || row.updatedAt === null
            ? []
            : [[row.postId, { count: row.count, updatedAt: row.updatedAt }] as const]
        ))
      })

      const history = Effect.fn("MemoryReads.history")(function*(userId: UserId, query: {
        readonly account?: AccountId | undefined
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const key = sql<string>`${memoryEvents.id}::text`

        const rows = yield* db.select({ event: memoryEvents, entry: memory }).from(memoryEvents)
          .innerJoin(memory, and(eq(memory.userId, memoryEvents.userId), eq(memory.id, memoryEvents.memoryId)))
          .where(and(
            eq(memoryEvents.userId, userId as `user_${string}`),
            query.account === undefined ? undefined : eq(memory.accountId, query.account as `account_${string}`),
            before(memoryEvents.at, key, cursor)
          )).orderBy(desc(memoryEvents.at), desc(key)).limit(size + 1).pipe(Effect.orDie)

        return pageOf(
          rows,
          size,
          (row) => ({ at: row.event.at.epochMilliseconds, key: toUUID(fromString(row.event.id, "mevent")) }),
          (page) =>
            page.map((row) =>
              new MemoryChange({
                event: toEvent(row.event),
                text: row.entry.text,
                scope: row.entry.scope,
                kind: row.entry.kind,
                accountId: row.entry.accountId as AccountId | null
              })
            )
        )
      })

      return MemoryReads.of({ brief, standings, postsRemembered, history })
    })
  )
}
