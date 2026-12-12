import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { ListedPerson } from "@envoyos/tide-domain/people/Person"
import {
  isInList,
  listsOf,
  type PersonSignals,
  type SmartList,
  THRESHOLDS
} from "@envoyos/tide-domain/people/SmartLists"
import { and, count, desc, eq, gte, inArray, lte, max, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { actions, views } from "../activity/tables.ts"
import { interactions } from "../engagement/tables.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { posts } from "../posts/tables.ts"
import { Topics } from "../topics/Topics.ts"
import { people, peopleSnapshots, relationshipChanges, relationships } from "./tables.ts"

/**
 * What put a person in a list, beside the rules' signals: their latest interaction with the account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Signals extends PersonSignals {
  readonly lastInteractionAt: number | null
}

const RECENT_DAYS = 21
const EARLIER_DAYS = 30
const GROWTH_DAYS = 30
/** A person is in the account's niche when at least this share of their posts tide saw are on its pillars. */
const NICHE_SHARE = 0.5
const NICHE_MIN_POSTS = 3

/** The account's actions that count as interacting with a person or their posts. */
const INTERACTING = ["like", "repost", "reply", "quote", "bookmark", "share", "follow"]

/**
 * The smart lists of the people around one of the user's accounts (`@envoyos/tide-domain/people/SmartLists`): each person's
 * signals read from the captures in a few grouped queries, then the domain's rules.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class PeopleLists extends Context.Service<PeopleLists, {
  /** Every person with any signal around the account, by X id. */
  readonly signals: (userId: UserId, account: AccountId) => Effect.Effect<ReadonlyMap<string, Signals>, NotFound>
  /** The people in `list` for the account, the most recently active first. */
  readonly list: (userId: UserId, list: SmartList, query: {
    readonly account: AccountId
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<Page<ListedPerson>, NotFound | InvalidRequest>
  /** The lists one person is in for the account. */
  readonly listsOf: (
    userId: UserId,
    account: AccountId,
    xUserId: string
  ) => Effect.Effect<ReadonlyArray<SmartList>, NotFound>
}>()("@envoyos/tide-server/PeopleLists") {
  static readonly layer = Layer.effect(
    PeopleLists,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const topics = yield* Topics

      // The account's people's signals; database failures are defects (the account was found).
      // Posts of each author the account kept on screen since `since` (distinct posts, then their authors: hashed, not
      // sorted), for `authors` or everyone.
      const readsOf = (
        owner: `user_${string}`,
        account: `account_${string}`,
        since: DateTime.Utc,
        authors?: ReadonlyArray<string>
      ) => {
        const read = db.selectDistinct({ xPostId: views.xPostId }).from(views).where(
          and(eq(views.userId, owner), eq(views.accountId, account), gte(views.at, since))
        ).as("read")
        return db.select({ xUserId: posts.authorXUserId, read: sql<number>`count(*)::int` }).from(read).innerJoin(
          posts,
          and(eq(posts.userId, owner), eq(posts.xPostId, read.xPostId))
        ).where(authors === undefined ? undefined : inArray(posts.authorXUserId, [...authors])).groupBy(
          posts.authorXUserId
        )
      }

      // The signals of everyone around the account (or `only` one person). Posts read and the niche are costly over
      // thousands of people: read only for the lists whose rules use them (`needs`).
      const read = Effect.fnUntraced(function*(
        userId: UserId,
        account: Account,
        only: string | undefined,
        needs: { readonly read: boolean; readonly niche: boolean }
      ) {
        const accountId = account.id
        const owner = userId as `user_${string}`
        const id = accountId as `account_${string}`
        const now = yield* DateTime.now
        const ago = (days: number) => DateTime.subtractDuration(now, Duration.days(days))
        const recent = ago(RECENT_DAYS)
        const earlier = ago(RECENT_DAYS + EARLIER_DAYS)
        const person = (column: unknown) => only === undefined ? undefined : eq(column as never, only)

        // Thousands of rows: only the columns needed, and times as milliseconds rather than dates (cheaper to read).
        const millisOf = (at: unknown) => sql<number | null>`(extract(epoch from ${at}) * 1000)::float8`
        // The account's actions on a person, or on their posts.
        const target = sql<string>`coalesce(${actions.xUserId}, ${posts.authorXUserId})`

        // Independent reads, each on its own connection: the signals take as long as the slowest, not their sum.
        const { before, changes, fromAccount, fromThem, profiles, reading, standing } = yield* Effect.all(
          {
            standing: db.select({
              xUserId: relationships.xUserId,
              following: relationships.following,
              followedBy: relationships.followedBy
            }).from(relationships).where(
              and(eq(relationships.userId, owner), eq(relationships.accountId, id), person(relationships.xUserId))
            ),

            fromThem: db.select({
              xUserId: interactions.xUserId,
              recent: sql<number>`count(*) filter (where ${interactions.at} >= ${DateTime.toDateUtc(recent)})::int`,
              earlier: sql<number>`count(*) filter (where ${interactions.at} < ${DateTime.toDateUtc(recent)})::int`,
              last: millisOf(max(interactions.at))
            }).from(interactions).where(and(
              eq(interactions.userId, owner),
              eq(interactions.accountId, id),
              gte(interactions.at, earlier),
              person(interactions.xUserId)
            )).groupBy(interactions.xUserId),

            fromAccount: db.select({
              xUserId: target,
              recent: sql<number>`count(*) filter (where ${actions.at} >= ${DateTime.toDateUtc(recent)})::int`,
              earlier: sql<number>`count(*) filter (where ${actions.at} < ${DateTime.toDateUtc(recent)})::int`,
              last: millisOf(max(actions.at))
            }).from(actions).leftJoin(posts, and(eq(posts.userId, actions.userId), eq(posts.xPostId, actions.xPostId)))
              .where(
                and(
                  eq(actions.userId, owner),
                  eq(actions.accountId, id),
                  inArray(actions.kind, INTERACTING),
                  gte(actions.at, earlier),
                  only === undefined ? undefined : sql`${target} = ${only}`
                )
              ).groupBy(target),

            reading: needs.read
              ? readsOf(owner, id, recent, only === undefined ? undefined : [only])
              : Effect.succeed([]),

            changes: db.select({
              xUserId: relationshipChanges.xUserId,
              change: relationshipChanges.change,
              at: millisOf(max(relationshipChanges.at))
            }).from(relationshipChanges).where(and(
              eq(relationshipChanges.userId, owner),
              eq(relationshipChanges.accountId, id),
              inArray(relationshipChanges.change, ["followedBy", "unfollowedBy"]),
              person(relationshipChanges.xUserId)
            )).groupBy(relationshipChanges.xUserId, relationshipChanges.change),

            // Read for all the user's people and matched in memory: thousands of ids as parameters cost more than the rows.
            profiles: db.select({
              xUserId: people.xUserId,
              followers: sql<number>`(${people.profile}->>'followers')::int`
            }).from(people).where(and(eq(people.userId, owner), person(people.xUserId))),
            // Followers 30 days ago: the latest count from then or before.
            before: db.selectDistinctOn([peopleSnapshots.xUserId], {
              xUserId: peopleSnapshots.xUserId,
              followers: peopleSnapshots.followers
            }).from(peopleSnapshots).where(and(
              eq(peopleSnapshots.userId, owner),
              person(peopleSnapshots.xUserId),
              lte(peopleSnapshots.capturedAt, ago(GROWTH_DAYS))
            )).orderBy(peopleSnapshots.xUserId, desc(peopleSnapshots.capturedAt))
          },
          { concurrency: "unbounded" }
        )

        const ids = new Set([
          ...standing.map((row) => row.xUserId),
          ...fromThem.map((row) => row.xUserId),
          ...fromAccount.flatMap((row) => row.xUserId === null ? [] : [row.xUserId]),
          ...reading.map((row) => row.xUserId),
          ...changes.map((row) => row.xUserId)
        ])
        // The account itself is never in its own lists.
        if (account.xUserId !== null) ids.delete(account.xUserId)
        if (ids.size === 0) return new Map<string, Signals>()
        const wanted = [...ids]

        // Being in the niche matters only to followers between the two notable counts: read for them alone.
        const followersOf = new Map(profiles.map((row) => [row.xUserId, row.followers]))
        const maybeNotable = standing.flatMap((row) => {
          const followers = followersOf.get(row.xUserId) ?? 0
          return row.followedBy && followers >= THRESHOLDS.notableInNiche && followers < THRESHOLDS.notable
            ? [row.xUserId]
            : []
        })
        const pillars = needs.niche ? (yield* memory.brief(userId, account.id)).pillars : []
        const niche = !needs.niche || pillars.length === 0 || maybeNotable.length === 0 ?
          [] :
          yield* db.select({
            xUserId: posts.authorXUserId,
            posts: count(),
            onTopic: sql<number>`count(*) filter (where ${topics.onAny(pillars)})::int`
          }).from(posts).where(and(eq(posts.userId, owner), inArray(posts.authorXUserId, maybeNotable))).groupBy(
            posts.authorXUserId
          )

        const byId = <A extends { xUserId: string | null }>(rows: ReadonlyArray<A>) =>
          new Map(rows.flatMap((row) => row.xUserId === null ? [] : [[row.xUserId, row] as const]))
        const standings = byId(standing)
        const theirs = byId(fromThem)
        const ours = byId(fromAccount)
        const reads = byId(reading)
        const counts = byId(profiles)
        const earlierCounts = byId(before)
        const topical = byId(niche)
        const lastChange = (xUserId: string, change: "followedBy" | "unfollowedBy") => {
          const at = changes.find((row) => row.xUserId === xUserId && row.change === change)?.at
          return at ?? null
        }

        return new Map(wanted.map((xUserId): [string, Signals] => {
          const them = theirs.get(xUserId)
          const us = ours.get(xUserId)
          const topicalRow = topical.get(xUserId)
          const last = [them?.last, us?.last].flatMap((at) => at === null || at === undefined ? [] : [at])
          return [xUserId, {
            follows: standings.get(xUserId)?.following ?? false,
            followedBy: standings.get(xUserId)?.followedBy ?? false,
            followers: counts.get(xUserId)?.followers ?? 0,
            followersBefore: earlierCounts.get(xUserId)?.followers ?? null,
            fromThem: { recent: them?.recent ?? 0, earlier: them?.earlier ?? 0 },
            fromAccount: { recent: us?.recent ?? 0, earlier: us?.earlier ?? 0 },
            read: reads.get(xUserId)?.read ?? 0,
            followedAt: lastChange(xUserId, "followedBy"),
            unfollowedAt: lastChange(xUserId, "unfollowedBy"),
            inNiche: topicalRow !== undefined && topicalRow.posts >= NICHE_MIN_POSTS &&
              topicalRow.onTopic / topicalRow.posts >= NICHE_SHARE,
            lastInteractionAt: last.length === 0 ? null : Math.max(...last)
          }]
        }))
      }, Effect.orDie)

      const signals = Effect.fn("PeopleLists.signals")(function*(userId: UserId, accountId: AccountId, only?: string) {
        return yield* read(userId, yield* accounts.get(userId, accountId), only, { read: true, niche: true })
      })

      const list = Effect.fn("PeopleLists.list")(function*(userId: UserId, list: SmartList, query: {
        readonly account: AccountId
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const now = (yield* DateTime.now).epochMilliseconds
        const account = yield* accounts.get(userId, query.account)
        const needs = { read: list === "readNotEngaged", niche: list === "notableFollowers" }
        const all = yield* read(userId, account, undefined, needs)

        // The most recently active first: an interaction, a follow or an unfollow, whichever is latest.
        const activeAt = (signals: Signals) =>
          Math.max(signals.lastInteractionAt ?? 0, signals.followedAt ?? 0, signals.unfollowedAt ?? 0)
        const members = [...all].filter(([, signals]) => isInList(list, signals, now)).map(([xUserId, signals]) => ({
          xUserId,
          signals,
          at: activeAt(signals)
        })).sort((a, b) => b.at - a.at || b.signals.followers - a.signals.followers || (a.xUserId < b.xUserId ? -1 : 1))
        const start = cursor === undefined
          ? 0
          : members.findIndex((member) => member.xUserId === cursor.key) + 1
        const rest = members.slice(start)
        const shown = rest.slice(0, size).map((member) => member.xUserId)

        const owner = userId as `user_${string}`
        const profiles = shown.length === 0 ?
          [] :
          yield* db.select({ xUserId: people.xUserId, profile: people.profile })
            .from(people).where(and(eq(people.userId, owner), inArray(people.xUserId, shown))).pipe(Effect.orDie)
        const standings = yield* memory.standings(userId, shown, account.id)
        const profileOf = new Map(profiles.map((row) => [row.xUserId, row.profile]))
        // Posts read are shown for every list: for the page's people only, when the list's rule didn't need them all.
        const readOf = new Map(
          needs.read || shown.length === 0
            ? [...all].map(([xUserId, signals]) => [xUserId, signals.read] as const)
            : (yield* readsOf(
              owner,
              account.id as `account_${string}`,
              DateTime.subtractDuration(
                DateTime.makeUnsafe(now),
                Duration.days(RECENT_DAYS)
              ),
              shown
            ).pipe(Effect.orDie)).map((row) => [row.xUserId, row.read] as const)
        )

        return pageOf(
          rest,
          size,
          (member) => ({ at: member.at, key: member.xUserId }),
          (page) =>
            page.flatMap(({ signals, xUserId }) => {
              const profile = profileOf.get(xUserId)
              return profile === undefined ? [] : [
                new ListedPerson({
                  profile,
                  follows: signals.follows,
                  followedBy: signals.followedBy,
                  fromThem: signals.fromThem.recent,
                  fromAccount: signals.fromAccount.recent,
                  read: readOf.get(xUserId) ?? 0,
                  lastInteractionAt: signals.lastInteractionAt === null
                    ? null
                    : DateTime.makeUnsafe(signals.lastInteractionAt),
                  standing: standings.get(xUserId) ?? { circle: null, reply: null }
                })
              ]
            })
        )
      })

      const listsOfPerson = Effect.fn("PeopleLists.listsOf")(
        function*(userId: UserId, account: AccountId, xUserId: string) {
          const found = (yield* signals(userId, account, xUserId)).get(xUserId)
          return found === undefined ? [] : listsOf(found, (yield* DateTime.now).epochMilliseconds)
        }
      )

      return PeopleLists.of({ signals: (userId, account) => signals(userId, account), list, listsOf: listsOfPerson })
    })
  )
}
