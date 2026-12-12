import { type InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { Interaction, PersonDetail, PersonRelation } from "@envoyos/tide-domain/people/Person"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import { and, asc, desc, eq, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { before, cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { actions } from "../activity/tables.ts"
import { interactions } from "../engagement/tables.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { PostCards } from "../posts/PostCards.ts"
import { posts } from "../posts/tables.ts"
import { PeopleLists } from "./PeopleLists.ts"
import { PeopleStats } from "./PeopleStats.ts"
import { people, peopleSnapshots, relationshipChanges, relationships } from "./tables.ts"

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (character) => `\\${character}`)

/**
 * People the user's accounts saw: found by handle, name or bio, each in full (with where they stand with the owner,
 * from memory with no account), and their interactions with one account both ways.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Directory extends Context.Service<Directory, {
  readonly search: (userId: UserId, query: {
    readonly q: string
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<Page<XUser>, InvalidRequest>
  readonly get: (userId: UserId, handle: string) => Effect.Effect<PersonDetail, NotFound>
  readonly history: (userId: UserId, handle: string, query: {
    readonly account: AccountId
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<Page<Interaction>, NotFound | InvalidRequest>
}>()("@envoyos/tide-server/Directory") {
  static readonly layer = Layer.effect(
    Directory,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const lists = yield* PeopleLists
      const cards = yield* PostCards
      const memory = yield* MemoryReads
      const stats = yield* PeopleStats

      const personOf = Effect.fnUntraced(function*(userId: UserId, handle: string) {
        const [row] = yield* db.select().from(people).where(and(
          eq(people.userId, userId as `user_${string}`),
          sql`lower(${people.handle}) = lower(${handle})`
        )).orderBy(desc(people.updatedAt)).limit(1).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "person", id: handle })
        return row
      })

      const search = Effect.fn("Directory.search")(function*(userId: UserId, query: {
        readonly q: string
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        const owner = userId as `user_${string}`
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const words = `%${escapeLike(query.q.trim().replace(/^@/, ""))}%`
        const rows = yield* db.select({ xUserId: people.xUserId, profile: people.profile, at: people.updatedAt }).from(
          people
        )
          .where(and(
            eq(people.userId, owner),
            or(
              sql`${people.handle} ilike ${words}`,
              sql`${people.profile}->>'name' ilike ${words}`,
              sql`${people.profile}->>'bio' ilike ${words}`
            ),
            before(people.updatedAt, people.xUserId, cursor)
          )).orderBy(desc(people.updatedAt), desc(people.xUserId)).limit(size + 1).pipe(Effect.orDie)

        return pageOf(
          rows,
          size,
          (row) => ({ at: row.at.epochMilliseconds, key: row.xUserId }),
          (page) => page.map((row) => row.profile)
        )
      })

      const get = Effect.fn("Directory.get")(function*(userId: UserId, handle: string) {
        const owner = userId as `user_${string}`
        const person = yield* personOf(userId, handle)
        const ofPerson = <T extends typeof peopleSnapshots | typeof relationships | typeof relationshipChanges>(
          table: T
        ) => and(eq(table.userId, owner), eq(table.xUserId, person.xUserId))

        const history = yield* db.select().from(peopleSnapshots).where(ofPerson(peopleSnapshots)).orderBy(
          asc(peopleSnapshots.capturedAt)
        ).pipe(Effect.orDie)
        const standing = yield* db.select().from(relationships).where(ofPerson(relationships)).pipe(Effect.orDie)
        const changes = yield* db.select().from(relationshipChanges).where(ofPerson(relationshipChanges)).orderBy(
          desc(relationshipChanges.at)
        ).pipe(Effect.orDie)
        const standings = yield* memory.standings(userId, [person.xUserId])

        const relations = yield* Effect.forEach(standing, (row) =>
          Effect.map(
            lists.listsOf(userId, row.accountId as AccountId, person.xUserId).pipe(Effect.orDie),
            (inLists) =>
              new PersonRelation({
                accountId: row.accountId as AccountId,
                follows: row.following,
                followedBy: row.followedBy,
                updatedAt: row.updatedAt,
                lists: inLists
              })
          ))

        return new PersonDetail({
          profile: person.profile,
          about: person.about,
          history: history.map((row) => ({
            at: row.capturedAt,
            followers: row.followers,
            following: row.following,
            posts: row.posts
          })),
          relations,
          changes: changes.map((row) => ({ accountId: row.accountId as AccountId, change: row.change, at: row.at })),
          standing: standings.get(person.xUserId) ?? { circle: null, reply: null },
          stats: yield* stats.of(userId, person.xUserId)
        })
      })

      const history = Effect.fn("Directory.history")(function*(userId: UserId, handle: string, query: {
        readonly account: AccountId
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        const owner = userId as `user_${string}`
        const account = query.account as `account_${string}`
        yield* accounts.get(userId, query.account)
        const person = yield* personOf(userId, handle)
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE

        const theirKey = sql<string>`'t:' || ${interactions.kind} || ':' || ${interactions.xPostId}`
        const theirs = yield* db.select({
          at: interactions.at,
          key: theirKey,
          kind: interactions.kind,
          xPostId: interactions.xPostId
        }).from(interactions).where(and(
          eq(interactions.userId, owner),
          eq(interactions.accountId, account),
          eq(interactions.xUserId, person.xUserId),
          before(interactions.at, theirKey, cursor)
        )).orderBy(desc(interactions.at), desc(theirKey)).limit(size + 1).pipe(Effect.orDie)

        const ourKey = sql<string>`'a:' || ${actions.captureId}::text || ':' || ${actions.record}`
        const ours = yield* db.select({
          at: actions.at,
          key: ourKey,
          kind: actions.kind,
          xPostId: actions.xPostId,
          text: actions.text
        })
          .from(actions).leftJoin(posts, and(eq(posts.userId, actions.userId), eq(posts.xPostId, actions.xPostId)))
          .where(and(
            eq(actions.userId, owner),
            eq(actions.accountId, account),
            or(eq(actions.xUserId, person.xUserId), eq(posts.authorXUserId, person.xUserId)),
            before(actions.at, ourKey, cursor)
          )).orderBy(desc(actions.at), desc(ourKey)).limit(size + 1).pipe(Effect.orDie)

        const merged = [
          ...theirs.map((row) => ({ ...row, direction: "fromThem" as const, text: null })),
          ...ours.map((row) => ({ ...row, direction: "fromAccount" as const }))
        ].sort((a, b) => b.at.epochMilliseconds - a.at.epochMilliseconds || (a.key < b.key ? 1 : -1)).slice(0, size + 1)
        const found = yield* cards.cards(
          userId,
          merged.flatMap((row) => row.xPostId === null || row.xPostId === "" ? [] : [row.xPostId])
        )

        return pageOf(
          merged,
          size,
          (row) => ({ at: row.at.epochMilliseconds, key: row.key }),
          (page) =>
            page.map((row) =>
              new Interaction({
                direction: row.direction,
                kind: row.kind,
                at: row.at,
                post: row.xPostId === null ? null : found.get(row.xPostId) ?? null,
                text: row.text
              })
            )
        )
      })

      return Directory.of({ search, get, history })
    })
  )
}
