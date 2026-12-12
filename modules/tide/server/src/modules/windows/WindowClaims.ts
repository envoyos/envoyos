import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { WINDOW_MAX_AGE } from "@envoyos/tide-domain/windows/Window"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { OpenReplyWindow } from "./OpenReplyWindow.ts"
import { replyWindows } from "./tables.ts"

/**
 * Claims the reply windows a parse's posts open: posts under `WINDOW_MAX_AGE`, not replies, not by one of the user's
 * accounts, whose author sits in a circle for an account. One row per account and post, claimed once ever (a second
 * parse showing the post claims nothing), each starting `OpenReplyWindow`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class WindowClaims extends Context.Service<WindowClaims, {
  /** Claims and starts a window for each new fresh circle post; returns how many. */
  readonly consider: (userId: UserId, posts: ReadonlyArray<XPost>) => Effect.Effect<number>
}>()("@envoyos/tide-server/WindowClaims") {
  static readonly layer = Layer.effect(
    WindowClaims,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const engine = yield* WorkflowEngine.WorkflowEngine

      const consider = Effect.fn("WindowClaims.consider")(function*(userId: UserId, posts: ReadonlyArray<XPost>) {
        const now = yield* DateTime.now
        const mine = (yield* accounts.list(userId)).filter((account) => account.xUserId !== null)
        const own = new Set(mine.map((account) => account.xUserId as string))
        const fresh = posts.filter((post) =>
          !own.has(post.authorId) && post.replyTo === null && post.repostOf === null &&
          now.epochMilliseconds - post.createdAt.epochMilliseconds < Duration.toMillis(WINDOW_MAX_AGE)
        )
        if (fresh.length === 0) return 0

        let started = 0
        for (const account of mine) {
          const standings = yield* memory.standings(
            userId,
            [...new Set(fresh.map((post) => post.authorId))],
            account.id
          )
          const claimed = fresh.filter((post) => standings.get(post.authorId)?.circle != null)
          if (claimed.length === 0) continue
          const rows = yield* db.insert(replyWindows).values(claimed.map((post) => ({
            userId: userId as `user_${string}`,
            accountId: account.id as `account_${string}`,
            postId: post.id,
            authorId: post.authorId,
            seenAt: now
          }))).onConflictDoNothing().returning({ postId: replyWindows.postId }).pipe(Effect.orDie)
          for (const { postId } of rows) {
            yield* OpenReplyWindow.execute({ userId, accountId: account.id as AccountId, postId }, { discard: true })
              .pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, engine))
          }
          started += rows.length
        }
        return started
      })

      return WindowClaims.of({ consider })
    })
  )
}
