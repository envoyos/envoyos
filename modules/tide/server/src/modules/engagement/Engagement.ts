import type { UserId } from "@envoyos/tide-domain/Ids"
import { sql } from "drizzle-orm"
import { chunksOf } from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Executor } from "../../platform/db/Database.ts"
import type { OwnedRow } from "../users/tables.ts"
import { interactions, xNotifications } from "./tables.ts"

type Row<T extends { $inferInsert: object }> = OwnedRow<T>

/**
 * What one capture told of engagement with the user's accounts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface EngagementRows {
  readonly notifications: ReadonlyArray<Row<typeof xNotifications>>
  readonly interactions: ReadonlyArray<Row<typeof interactions>>
}

const CHUNK = 500

/**
 * Engagement with the user's accounts, written from parsed captures: X's notifications as last seen (an earlier
 * sighting parsed later changes nothing), and who liked, reposted, followed, replied to, quoted or mentioned each
 * account (kept at the first time seen).
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Engagement extends Context.Service<Engagement, {
  readonly save: (executor: Executor, userId: UserId, rows: EngagementRows) => Effect.Effect<void>
}>()("@envoyos/tide-server/Engagement") {
  static readonly layer = Layer.succeed(
    Engagement,
    Engagement.of({
      save: Effect.fn("Engagement.save")(function*(executor: Executor, userId: UserId, rows: EngagementRows) {
        const owner = userId as `user_${string}`
        // The latest sighting of each notification: X rewords one as more people join it ("and 3 others").
        const latest = new Map<string, Row<typeof xNotifications>>()
        for (const row of rows.notifications) {
          const key = `${row.accountId}:${row.xNotificationId}`
          const before = latest.get(key)
          const at = (value: Row<typeof xNotifications>) => value.seenAt?.epochMilliseconds ?? 0
          if (before === undefined || at(row) >= at(before)) latest.set(key, row)
        }
        for (const chunk of chunksOf([...latest.values()], CHUNK)) {
          yield* executor.insert(xNotifications).values(chunk.map((row) => ({ ...row, userId: owner } as never)))
            .onConflictDoUpdate({
              target: [xNotifications.userId, xNotifications.accountId, xNotifications.xNotificationId],
              set: {
                kind: sql`excluded.kind`,
                icon: sql`excluded.icon`,
                message: sql`excluded.message`,
                url: sql`excluded.url`,
                at: sql`excluded.at`,
                actorIds: sql`excluded.actor_ids`,
                postIds: sql`excluded.post_ids`,
                seenAt: sql`excluded.seen_at`,
                parserVersion: sql`excluded.parser_version`
              },
              setWhere: sql`excluded.seen_at >= ${xNotifications.seenAt}`
            })
        }
        // One statement can't touch a row twice: the earliest of each person, kind and post first.
        const earliest = new Map<string, Row<typeof interactions>>()
        for (const row of rows.interactions) {
          const key = `${row.accountId}:${row.xUserId}:${row.kind}:${row.xPostId}`
          const before = earliest.get(key)
          if (before === undefined || row.at.epochMilliseconds < before.at.epochMilliseconds) earliest.set(key, row)
        }
        for (const chunk of chunksOf([...earliest.values()], CHUNK)) {
          yield* executor.insert(interactions).values(chunk.map((row) => ({ ...row, userId: owner } as never)))
            .onConflictDoUpdate({
              target: [
                interactions.userId,
                interactions.accountId,
                interactions.xUserId,
                interactions.kind,
                interactions.xPostId
              ],
              set: { at: sql`least(${interactions.at}, excluded.at)` }
            })
        }
      }, Effect.orDie)
    })
  )
}
