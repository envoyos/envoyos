import { AccountOverview, type AccountXProfile, type FollowerCount } from "@envoyos/tide-domain/accounts/Account"
import { type GoalProgress, progressOf } from "@envoyos/tide-domain/accounts/GoalProgress"
import type { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { and, asc, desc, eq, gt, gte, lte, max } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { actions, views } from "../activity/tables.ts"
import { postAnalytics } from "../analytics/tables.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { people, peopleSnapshots } from "../people/tables.ts"
import { sightings } from "../posts/tables.ts"
import { Accounts } from "./Accounts.ts"

/**
 * The user's active accounts side by side: followers now and a week ago (from each account's own profile, as the
 * captures showed it), when it was last captured, and when its analytics were; and how an account's follower goal is
 * going.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AccountOverviews extends Context.Service<AccountOverviews, {
  readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<AccountOverview>>
  /**
   * The progress of the follower goal in the account's brief, `null` without one. It starts from the followers last
   * captured when the goal was set, or the first captured after.
   */
  readonly goal: (userId: UserId, account: AccountId) => Effect.Effect<GoalProgress | null, NotFound>
}>()("@envoyos/tide-server/AccountOverviews") {
  static readonly layer = Layer.effect(
    AccountOverviews,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads

      const list = Effect.fn("AccountOverviews.list")(function*(userId: UserId) {
        const owner = userId as `user_${string}`
        const weekAgo = DateTime.subtractDuration(yield* DateTime.now, Duration.days(7))

        return yield* Effect.forEach(yield* accounts.list(userId), (account) =>
          Effect.gen(function*() {
            const id = account.id as `account_${string}`
            const [served] = yield* db.select({ at: max(sightings.servedAt) }).from(sightings).where(
              and(eq(sightings.userId, owner), eq(sightings.accountId, id))
            )
            const [read] = yield* db.select({ at: max(views.at) }).from(views).where(
              and(eq(views.userId, owner), eq(views.accountId, id))
            )
            const [done] = yield* db.select({ at: max(actions.at) }).from(actions).where(
              and(eq(actions.userId, owner), eq(actions.accountId, id))
            )
            const seen = [served?.at, read?.at, done?.at].flatMap((at) => at === null || at === undefined ? [] : [at])
            const [analytics] = yield* db.select({ at: max(postAnalytics.capturedAt) }).from(postAnalytics).where(
              and(eq(postAnalytics.userId, owner), eq(postAnalytics.accountId, id))
            )

            let followers: number | null = null
            let followersWeekAgo: number | null = null
            let profile: AccountXProfile | null = null
            let followerHistory: Array<FollowerCount> = []
            if (account.xUserId !== null) {
              const [own] = yield* db.select({ profile: people.profile }).from(people).where(
                and(eq(people.userId, owner), eq(people.xUserId, account.xUserId))
              )
              const [before] = yield* db.select({
                at: peopleSnapshots.capturedAt,
                followers: peopleSnapshots.followers
              }).from(
                peopleSnapshots
              ).where(
                and(
                  eq(peopleSnapshots.userId, owner),
                  eq(peopleSnapshots.xUserId, account.xUserId),
                  lte(peopleSnapshots.capturedAt, weekAgo)
                )
              ).orderBy(desc(peopleSnapshots.capturedAt)).limit(1)
              const since = yield* db.select({ at: peopleSnapshots.capturedAt, followers: peopleSnapshots.followers })
                .from(peopleSnapshots).where(
                  and(
                    eq(peopleSnapshots.userId, owner),
                    eq(peopleSnapshots.xUserId, account.xUserId),
                    gt(peopleSnapshots.capturedAt, weekAgo)
                  )
                ).orderBy(asc(peopleSnapshots.capturedAt))
              followers = own?.profile.followers ?? null
              followersWeekAgo = before?.followers ?? null
              profile = own === undefined ?
                null :
                { name: own.profile.name, avatarUrl: own.profile.avatarUrl, verified: own.profile.verified }
              followerHistory = [...(before === undefined ? [] : [before]), ...since]
            }

            return new AccountOverview({
              account,
              followers,
              followersWeekAgo,
              lastCaptureAt: seen.length === 0 ? null : seen.reduce((later, at) => DateTime.max(later, at)),
              analyticsAt: analytics?.at ?? null,
              profile,
              followerHistory
            })
          }).pipe(Effect.withSpan("AccountOverviews.account"), Effect.orDie))
      })

      const goal = Effect.fn("AccountOverviews.goal")(function*(userId: UserId, accountId: AccountId) {
        const account = yield* accounts.get(userId, accountId)
        const target = (yield* memory.brief(userId, accountId)).goal
        if (target === null) return null

        const owner = userId as `user_${string}`
        const xUserId = account.xUserId
        const [own] = xUserId === null ? [] : yield* db.select({ profile: people.profile }).from(people).where(
          and(eq(people.userId, owner), eq(people.xUserId, xUserId))
        ).pipe(Effect.orDie)
        const snapshot = (at: typeof lte) =>
          xUserId === null ? Effect.succeed([]) : db.select({ followers: peopleSnapshots.followers }).from(
            peopleSnapshots
          ).where(and(
            eq(peopleSnapshots.userId, owner),
            eq(peopleSnapshots.xUserId, xUserId),
            at(peopleSnapshots.capturedAt, target.since)
          )).orderBy(at === lte ? desc(peopleSnapshots.capturedAt) : asc(peopleSnapshots.capturedAt)).limit(1).pipe(
            Effect.orDie
          )
        const [before] = yield* snapshot(lte)
        const [after] = before === undefined ? yield* snapshot(gte) : []
        const startValue = (before ?? after)?.followers ?? null
        const current = own?.profile.followers ?? null

        return {
          goal: { followers: target.followers, by: target.by, since: target.since, startValue },
          current,
          ...progressOf(
            {
              followers: target.followers,
              by: target.by.epochMilliseconds,
              since: target.since.epochMilliseconds,
              startValue
            },
            current,
            (yield* DateTime.now).epochMilliseconds
          )
        }
      })

      return AccountOverviews.of({ list, goal })
    })
  )
}
