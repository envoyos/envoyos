// What parsing a capture changes, measured inside the transaction a dry run rolls back: every table's rows for the
// user before and after, and of the capture's posts and people, which ones' content differs.
import type { UserId } from "@envoyos/tide-domain/Ids"
import { and, count, eq, inArray, sql } from "drizzle-orm"
import type { PgTable } from "drizzle-orm/pg-core"
import { chunksOf } from "effect/Array"
import * as Effect from "effect/Effect"
import type { Executor } from "../../platform/db/Database.ts"
import { actions, browsingSessions, clicks, searches, videoWatches, views } from "../activity/tables.ts"
import { accountDaily, audienceBreakdown, audienceHourly, postAnalytics, videoDaily } from "../analytics/tables.ts"
import { interactions, xNotifications } from "../engagement/tables.ts"
import {
  people,
  peopleSnapshots,
  recommendations,
  relationshipChanges,
  relationshipHistory,
  relationships
} from "../people/tables.ts"
import { postMetrics, posts, postStates, sightings } from "../posts/tables.ts"
import { trends } from "../trends/tables.ts"
import { unknownOperations } from "./tables.ts"

/** The tables a capture writes, by the name a dry run reports them under. */
const TABLES: ReadonlyArray<readonly [string, PgTable & { userId: unknown }]> = [
  ["posts", posts],
  ["postMetrics", postMetrics],
  ["sightings", sightings],
  ["postStates", postStates],
  ["people", people],
  ["peopleSnapshots", peopleSnapshots],
  ["relationships", relationships],
  ["relationshipHistory", relationshipHistory],
  ["relationshipChanges", relationshipChanges],
  ["recommendations", recommendations],
  ["notifications", xNotifications],
  ["interactions", interactions],
  ["postAnalytics", postAnalytics],
  ["accountDaily", accountDaily],
  ["audienceHourly", audienceHourly],
  ["audienceBreakdown", audienceBreakdown],
  ["videoDaily", videoDaily],
  ["actions", actions],
  ["clicks", clicks],
  ["views", views],
  ["videoWatches", videoWatches],
  ["searches", searches],
  ["sessions", browsingSessions],
  ["trends", trends],
  ["unknownOperations", unknownOperations]
]

/**
 * The user's rows per table, and a fingerprint of each of `postIds`' and `personIds`' content.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Snapshot {
  readonly counts: Readonly<Record<string, number>>
  readonly posts: ReadonlyMap<string, string>
  readonly people: ReadonlyMap<string, string>
}

/**
 * A snapshot of what the user's tables hold, read with `executor` (the dry run's transaction).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const snapshotOf = Effect.fnUntraced(function*(
  executor: Executor,
  userId: UserId,
  postIds: ReadonlyArray<string>,
  personIds: ReadonlyArray<string>
) {
  const owner = userId as `user_${string}`
  const counts: Record<string, number> = {}
  for (const [name, table] of TABLES) {
    const [row] = yield* executor.select({ n: count() }).from(table)
      .where(eq((table as typeof posts).userId, owner))
    counts[name] = row?.n ?? 0
  }
  const postPrints = new Map<string, string>()
  for (const chunk of chunksOf(postIds, 500)) {
    const rows = yield* executor.select({ id: posts.xPostId, print: sql<string>`md5(${posts.post}::text)` })
      .from(posts).where(and(eq(posts.userId, owner), inArray(posts.xPostId, chunk)))
    for (const row of rows) postPrints.set(row.id, row.print)
  }
  const personPrints = new Map<string, string>()
  for (const chunk of chunksOf(personIds, 500)) {
    const rows = yield* executor.select({ id: people.xUserId, print: sql<string>`md5(${people.profile}::text)` })
      .from(people).where(and(eq(people.userId, owner), inArray(people.xUserId, chunk)))
    for (const row of rows) personPrints.set(row.id, row.print)
  }
  return { counts, posts: postPrints, people: personPrints } satisfies Snapshot
})

/**
 * Per table, the rows added from `before` to `after`, and the posts and people whose content changed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const diffOf = (before: Snapshot, after: Snapshot): Record<string, { added: number; changed: number }> => {
  const changed = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>) =>
    [...b].filter(([id, print]) => a.has(id) && a.get(id) !== print).length
  return Object.fromEntries(
    Object.keys(after.counts).map((name) => [name, {
      added: Math.max(0, (after.counts[name] ?? 0) - (before.counts[name] ?? 0)),
      changed: name === "posts"
        ? changed(before.posts, after.posts)
        : name === "people"
        ? changed(before.people, after.people)
        : 0
    }])
  )
}
