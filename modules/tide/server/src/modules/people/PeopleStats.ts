import { type InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { AccountId, SuggestionId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { hasPassed } from "@envoyos/tide-domain/notifications/Notification"
import { circleRank } from "@envoyos/tide-domain/people/Circles"
import { PersonStats } from "@envoyos/tide-domain/people/PeopleStats"
import { type PersonStanding, WaitingPerson } from "@envoyos/tide-domain/people/Person"
import { WAITING_DAYS, waitingOf } from "@envoyos/tide-domain/people/Waiting"
import { dayOf } from "@envoyos/tide-domain/plan/Plan"
import { OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, eq, gte, inArray, isNotNull, isNull, max, ne, notInArray, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { accounts as accountsTable } from "../accounts/tables.ts"
import { actions } from "../activity/tables.ts"
import { interactions } from "../engagement/tables.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { PostCards } from "../posts/PostCards.ts"
import { posts } from "../posts/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { suggestions } from "../suggestions/tables.ts"
import { people, peopleStats } from "./tables.ts"

/** Counts cover this many days. */
const STATS_DAYS = 30

/** The nightly run waits for this time on each user's clock. */
const NIGHTLY_AT = "03:30"

const quotedPosts = alias(posts, "quoted")

type Row = typeof peopleStats.$inferSelect

const toStats = (row: Row) =>
  new PersonStats({
    accountId: row.accountId as AccountId,
    xUserId: row.xUserId as XUserId,
    theirReplies30d: row.theirReplies30d,
    yourReplies30d: row.yourReplies30d,
    theirMentions30d: row.theirMentions30d,
    theirLikes30d: row.theirLikes30d,
    yourQuotes30d: row.yourQuotes30d,
    lastFromThemAt: row.lastFromThemAt,
    lastFromYouAt: row.lastFromYouAt,
    waitingSince: row.waitingSince,
    waitingPostId: row.waitingPostId as XPostId | null,
    computedAt: row.computedAt
  })

// One person's tallies while a refresh reads.
interface Tally {
  theirReplies: number
  theirMentions: number
  theirLikes: number
  yourReplies: number
  yourQuotes: number
  lastFromThem: number | null
  lastFromYou: number | null
  fromThem: Array<{ readonly postId: XPostId; readonly at: number; readonly conversationId: string }>
  fromAccount: Array<{ readonly at: number; readonly conversationId: string }>
}

const later = (a: number | null, b: number) => a === null || b > a ? b : a

/**
 * How each person and each of the user's accounts answer each other, kept in `people_stats`: 30-day counts both ways
 * and who waits for an answer (`waitingOf`), refreshed for the people a parse touched and for everyone nightly. A
 * waiting person clears when a capture shows the account's reply in that conversation, when the owner says done, or
 * after `WAITING_DAYS`. Posts deleted on X count for nothing.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class PeopleStats extends Context.Service<PeopleStats, {
  /**
   * Recomputes the account's rows for these people, or for everyone it answered or heard from in 30 days (rows of
   * people with nothing left are removed). Idempotent: the same captures write the same rows. Returns how many rows.
   */
  readonly refresh: (
    userId: UserId,
    accountId: AccountId,
    xUserIds?: ReadonlyArray<string> | undefined
  ) => Effect.Effect<number>
  /** After a parse: refreshes the people it touched, per account, and tells the user's open tabs. */
  readonly afterParse: (
    userId: UserId,
    touched: ReadonlyArray<{ readonly accountId: AccountId; readonly xUserId: string }>
  ) => Effect.Effect<void>
  /** People waiting, closest circle first, then the longest waiting; one account's, or every account's. */
  readonly waiting: (userId: UserId, query: {
    readonly account?: AccountId | undefined
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<Page<WaitingPerson>, NotFound | InvalidRequest>
  /** A person's rows with each account. */
  readonly of: (userId: UserId, xUserId: string) => Effect.Effect<ReadonlyArray<PersonStats>>
  /** The owner's "Done": the person waits no more, until a newer post of theirs. */
  readonly done: (userId: UserId, accountId: AccountId, xUserId: string) => Effect.Effect<void, NotFound>
  /**
   * The nightly run, for every user whose clock passed `NIGHTLY_AT` with no row computed on their day yet: each
   * account refreshed whole. One user's failure is logged and never stops the rest. Returns the users refreshed.
   */
  readonly sweep: Effect.Effect<number>
}>()("@envoyos/tide-server/PeopleStats") {
  static readonly layer = Layer.effect(
    PeopleStats,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const cards = yield* PostCards
      const live = yield* LiveEvents
      const settings = yield* UserSettings

      const refresh = Effect.fn("PeopleStats.refresh")(function*(
        userId: UserId,
        accountId: AccountId,
        xUserIds?: ReadonlyArray<string> | undefined
      ) {
        const account = yield* accounts.get(userId, accountId).pipe(Effect.orDie)
        const me = account.xUserId
        if (me === null) return 0
        const owner = userId as `user_${string}`
        const scoped = xUserIds === undefined ? undefined : [...new Set(xUserIds)].filter((id) => id !== me)
        if (scoped !== undefined && scoped.length === 0) return 0
        const now = yield* DateTime.now
        const since = DateTime.subtractDuration(now, Duration.days(STATS_DAYS))
        const shown = and(eq(posts.userId, owner), isNull(posts.deletedAt), sql`${posts.post}->>'repostOf' is null`)

        // Their posts that reply to, quote or mention the account: what the mentions list reads.
        const replied = sql`${posts.post}->'replyTo'->>'userId' = ${me}`
        const mentioned = sql`${posts.post}->'entities'->'mentions' @> ${JSON.stringify([{ xUserId: me }])}::jsonb`
        const quoted = inArray(
          sql`${posts.post}->>'quoteOf'`,
          db.select({ id: quotedPosts.xPostId }).from(quotedPosts).where(
            and(eq(quotedPosts.userId, owner), eq(quotedPosts.authorXUserId, me))
          )
        )
        const theirs = yield* db.select({
          postId: posts.xPostId,
          author: posts.authorXUserId,
          at: posts.createdAt,
          conversationId: sql<string>`${posts.post}->>'conversationId'`,
          replied: sql<boolean>`${replied}`
        }).from(posts).where(and(
          shown,
          ne(posts.authorXUserId, me),
          gte(posts.createdAt, since),
          or(replied, mentioned, quoted),
          scoped === undefined ? undefined : inArray(posts.authorXUserId, scoped)
        )).pipe(Effect.orDie)

        // The account's replies and quotes: whom they answered, and in which conversation.
        const answeredTo = sql<string | null>`${posts.post}->'replyTo'->>'userId'`
        const yours = yield* db.select({
          at: posts.createdAt,
          conversationId: sql<string>`${posts.post}->>'conversationId'`,
          repliedTo: answeredTo,
          quotedAuthor: quotedPosts.authorXUserId
        }).from(posts).leftJoin(
          quotedPosts,
          and(eq(quotedPosts.userId, posts.userId), eq(quotedPosts.xPostId, sql`${posts.post}->>'quoteOf'`))
        ).where(and(
          shown,
          eq(posts.authorXUserId, me),
          gte(posts.createdAt, since),
          or(isNotNull(answeredTo), isNotNull(quotedPosts.xPostId)),
          scoped === undefined ? undefined : or(inArray(answeredTo, scoped), inArray(quotedPosts.authorXUserId, scoped))
        )).pipe(Effect.orDie)

        // Replies the account sent that no capture showed as a post yet: X's own request names the post answered.
        const theirIds = theirs.map((row) => row.postId)
        const sent = theirIds.length === 0 ? [] : yield* db.select({ postId: actions.xPostId, at: actions.at })
          .from(actions).where(and(
            eq(actions.userId, owner),
            eq(actions.accountId, accountId as `account_${string}`),
            eq(actions.kind, "reply"),
            inArray(actions.xPostId, theirIds)
          )).pipe(Effect.orDie)

        const likes = yield* db.select({ person: interactions.xUserId, at: interactions.at }).from(interactions).where(
          and(
            eq(interactions.userId, owner),
            eq(interactions.accountId, accountId as `account_${string}`),
            eq(interactions.kind, "liked"),
            gte(interactions.at, since),
            scoped === undefined ? undefined : inArray(interactions.xUserId, scoped)
          )
        ).pipe(Effect.orDie)

        const tallies = new Map<string, Tally>()
        const tallyOf = (person: string) => {
          const known = tallies.get(person)
          if (known !== undefined) return known
          const made: Tally = {
            theirReplies: 0,
            theirMentions: 0,
            theirLikes: 0,
            yourReplies: 0,
            yourQuotes: 0,
            lastFromThem: null,
            lastFromYou: null,
            fromThem: [],
            fromAccount: []
          }
          tallies.set(person, made)
          return made
        }
        const theirPost = new Map(theirs.map((row) => [row.postId, row]))
        for (const row of theirs) {
          const tally = tallyOf(row.author)
          if (row.replied) tally.theirReplies++
          else tally.theirMentions++
          tally.lastFromThem = later(tally.lastFromThem, row.at.epochMilliseconds)
          tally.fromThem.push({
            postId: row.postId as XPostId,
            at: row.at.epochMilliseconds,
            conversationId: row.conversationId
          })
        }
        for (const row of yours) {
          const person = row.repliedTo ?? row.quotedAuthor
          if (person === null || person === me) continue
          const tally = tallyOf(person)
          if (row.repliedTo !== null) tally.yourReplies++
          else tally.yourQuotes++
          tally.lastFromYou = later(tally.lastFromYou, row.at.epochMilliseconds)
          tally.fromAccount.push({ at: row.at.epochMilliseconds, conversationId: row.conversationId })
        }
        for (const action of sent) {
          const answered = action.postId === null ? undefined : theirPost.get(action.postId)
          if (answered === undefined) continue
          tallyOf(answered.author).fromAccount.push({
            at: action.at.epochMilliseconds,
            conversationId: answered.conversationId
          })
        }
        for (const like of likes) {
          const tally = tallyOf(like.person)
          tally.theirLikes++
          tally.lastFromThem = later(tally.lastFromThem, like.at.epochMilliseconds)
        }

        // Only people tide keeps a profile of have a row.
        const known = tallies.size === 0 ? [] : yield* db.select({ id: people.xUserId }).from(people).where(
          and(eq(people.userId, owner), inArray(people.xUserId, [...tallies.keys()]))
        ).pipe(Effect.orDie)
        const stored = yield* db.select({ xUserId: peopleStats.xUserId, doneAt: peopleStats.doneAt }).from(peopleStats)
          .where(and(
            eq(peopleStats.userId, owner),
            eq(peopleStats.accountId, accountId as `account_${string}`),
            scoped === undefined ? undefined : inArray(peopleStats.xUserId, scoped)
          )).pipe(Effect.orDie)
        const doneAt = new Map(stored.map((row) => [row.xUserId, row.doneAt]))
        const at = (ms: number | null) => ms === null ? null : DateTime.makeUnsafe(ms)

        const rows = known.map(({ id }) => {
          const tally = tallies.get(id)!
          const done = doneAt.get(id) ?? null
          const waiting = waitingOf({
            fromThem: tally.fromThem,
            fromAccount: tally.fromAccount,
            doneAt: done?.epochMilliseconds ?? null,
            now: now.epochMilliseconds
          })
          return {
            userId: owner,
            accountId: accountId as `account_${string}`,
            xUserId: id,
            theirReplies30d: tally.theirReplies,
            yourReplies30d: tally.yourReplies,
            theirMentions30d: tally.theirMentions,
            theirLikes30d: tally.theirLikes,
            yourQuotes30d: tally.yourQuotes,
            lastFromThemAt: at(tally.lastFromThem),
            lastFromYouAt: at(tally.lastFromYou),
            waitingSince: at(waiting?.since ?? null),
            waitingPostId: waiting?.postId ?? null,
            doneAt: done,
            computedAt: now
          }
        })

        yield* db.transaction(Effect.fnUntraced(function*(tx) {
          // People with nothing in 30 days have no row.
          yield* tx.delete(peopleStats).where(and(
            eq(peopleStats.userId, owner),
            eq(peopleStats.accountId, accountId as `account_${string}`),
            scoped === undefined ? undefined : inArray(peopleStats.xUserId, scoped),
            rows.length === 0 ? undefined : notInArray(peopleStats.xUserId, rows.map((row) => row.xUserId))
          ))
          if (rows.length === 0) return
          yield* tx.insert(peopleStats).values(rows).onConflictDoUpdate({
            target: [peopleStats.userId, peopleStats.accountId, peopleStats.xUserId],
            set: {
              theirReplies30d: sql`excluded.their_replies_30d`,
              yourReplies30d: sql`excluded.your_replies_30d`,
              theirMentions30d: sql`excluded.their_mentions_30d`,
              theirLikes30d: sql`excluded.their_likes_30d`,
              yourQuotes30d: sql`excluded.your_quotes_30d`,
              lastFromThemAt: sql`excluded.last_from_them_at`,
              lastFromYouAt: sql`excluded.last_from_you_at`,
              waitingSince: sql`excluded.waiting_since`,
              waitingPostId: sql`excluded.waiting_post_id`,
              computedAt: sql`excluded.computed_at`
            }
          })
        })).pipe(Effect.orDie)
        return rows.length
      })

      const afterParse = Effect.fn("PeopleStats.afterParse")(function*(
        userId: UserId,
        touched: ReadonlyArray<{ readonly accountId: AccountId; readonly xUserId: string }>
      ) {
        const byAccount = new Map<AccountId, Set<string>>()
        for (const { accountId, xUserId } of touched) {
          byAccount.set(accountId, (byAccount.get(accountId) ?? new Set()).add(xUserId))
        }
        for (const [accountId, ids] of byAccount) {
          yield* refresh(userId, accountId, [...ids])
          yield* live.publish(userId, LiveEvent.cases.WaitingChanged.make({ accountId }))
        }
      })

      const waiting = Effect.fn("PeopleStats.waiting")(function*(userId: UserId, query: {
        readonly account?: AccountId | undefined
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const now = yield* DateTime.now
        const rows = yield* db.select().from(peopleStats).where(and(
          eq(peopleStats.userId, userId as `user_${string}`),
          query.account === undefined ? undefined : eq(peopleStats.accountId, query.account as `account_${string}`),
          gte(peopleStats.waitingSince, DateTime.subtractDuration(now, Duration.days(WAITING_DAYS)))
        )).pipe(Effect.orDie)

        // Circles are memory, per account: ranked here, then paged by (rank, since, account, person).
        const byAccount = new Map<string, Array<Row>>()
        for (const row of rows) byAccount.set(row.accountId, [...(byAccount.get(row.accountId) ?? []), row])
        const standings = new Map<string, PersonStanding>()
        for (const [accountId, group] of byAccount) {
          const found = yield* memory.standings(userId, group.map((row) => row.xUserId), accountId as AccountId)
          for (const row of group) {
            standings.set(`${accountId}:${row.xUserId}`, found.get(row.xUserId) ?? { circle: null, reply: null })
          }
        }
        const keyOf = (row: Row) =>
          `${String(row.waitingSince!.epochMilliseconds).padStart(15, "0")}:${row.accountId}:${row.xUserId}`
        const rankOf = (row: Row) => circleRank(standings.get(`${row.accountId}:${row.xUserId}`)?.circle ?? null)
        const ordered = rows.toSorted((a, b) => rankOf(a) - rankOf(b) || keyOf(a).localeCompare(keyOf(b)))
          .filter((row) =>
            cursor === undefined || rankOf(row) > cursor.at || (rankOf(row) === cursor.at && keyOf(row) > cursor.key)
          ).slice(0, size + 1)

        const page = ordered.slice(0, size)
        const found = yield* cards.cards(userId, page.flatMap((row) => row.waitingPostId ?? []))
        const postIds = [...found.keys()]
        const open = postIds.length === 0 ? [] : yield* db.select({
          id: suggestions.id,
          accountId: suggestions.accountId,
          target: suggestions.targetPostId
        }).from(suggestions).where(and(
          eq(suggestions.userId, userId as `user_${string}`),
          inArray(suggestions.targetPostId, postIds),
          inArray(suggestions.status, [...OpenStatus.literals]),
          inArray(suggestions.kind, ["mentionReply", "reply"])
        )).pipe(Effect.orDie)

        return pageOf(
          ordered,
          size,
          (row) => ({ at: rankOf(row), key: keyOf(row) }),
          (rows) =>
            rows.flatMap((row) => {
              // A post deleted since has no card: nothing waits on it.
              const card = row.waitingPostId === null ? undefined : found.get(row.waitingPostId)
              if (card === undefined || card.author === null) return []
              return [
                new WaitingPerson({
                  accountId: row.accountId as AccountId,
                  person: card.author,
                  post: card,
                  standing: standings.get(`${row.accountId}:${row.xUserId}`) ?? { circle: null, reply: null },
                  waitingSince: row.waitingSince!,
                  suggestionId: (open.find((each) =>
                    each.accountId === row.accountId && each.target === row.waitingPostId
                  )
                    ?.id ?? null) as SuggestionId | null,
                  stats: toStats(row)
                })
              ]
            })
        )
      })

      const of = Effect.fn("PeopleStats.of")(function*(userId: UserId, xUserId: string) {
        const rows = yield* db.select().from(peopleStats).where(
          and(eq(peopleStats.userId, userId as `user_${string}`), eq(peopleStats.xUserId, xUserId))
        ).orderBy(peopleStats.accountId).pipe(Effect.orDie)
        return rows.map(toStats)
      })

      const done = Effect.fn("PeopleStats.done")(function*(userId: UserId, accountId: AccountId, xUserId: string) {
        yield* accounts.get(userId, accountId)
        const [row] = yield* db.update(peopleStats).set({
          doneAt: yield* DateTime.now,
          waitingSince: null,
          waitingPostId: null
        }).where(and(
          eq(peopleStats.userId, userId as `user_${string}`),
          eq(peopleStats.accountId, accountId as `account_${string}`),
          eq(peopleStats.xUserId, xUserId)
        )).returning({ xUserId: peopleStats.xUserId }).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "person", id: xUserId })
        yield* live.publish(userId, LiveEvent.cases.WaitingChanged.make({ accountId }))
      })

      const sweep = Effect.gen(function*() {
        const now = yield* DateTime.now
        const users = yield* db.selectDistinct({ userId: accountsTable.userId }).from(accountsTable)
          .where(isNull(accountsTable.archivedAt)).pipe(Effect.orDie)
        let refreshed = 0
        for (const { userId } of users) {
          const run = Effect.gen(function*() {
            const { timeZone } = yield* settings.get(userId as UserId)
            if (!hasPassed(now, timeZone, NIGHTLY_AT)) return
            const [last] = yield* db.select({ at: max(peopleStats.computedAt) }).from(peopleStats)
              .where(eq(peopleStats.userId, userId)).pipe(Effect.orDie)
            const today = dayOf(now.epochMilliseconds, timeZone)
            if (last?.at != null && dayOf(last.at.epochMilliseconds, timeZone) === today) return
            for (const account of yield* accounts.list(userId as UserId)) yield* refresh(userId as UserId, account.id)
            refreshed++
          })
          yield* run.pipe(
            Effect.catchCause((cause) => Effect.logError("People stats failed for a user", { userId }, cause))
          )
        }
        return refreshed
      }).pipe(Effect.withSpan("PeopleStats.sweep"))

      return PeopleStats.of({ refresh, afterParse, waiting, of, done, sweep })
    })
  )
}
