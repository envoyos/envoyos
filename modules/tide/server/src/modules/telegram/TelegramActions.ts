import type { UserId } from "@envoyos/tide-domain/Ids"
import {
  ACTION_BUTTONS,
  actionExpiresAt,
  actionIdFrom,
  SINGLE_USE,
  type TelegramAction
} from "@envoyos/tide-domain/telegram/Actions"
import { and, eq, isNull, lt } from "drizzle-orm"
import type * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as Cron from "effect/Cron"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { randomBytes } from "node:crypto"
import { Database } from "../../platform/db/Database.ts"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { ActionButtons } from "./Interactions.ts"
import { telegramActions } from "./tables.ts"

/** Rows expired this long ago are deleted. */
const KEPT_AFTER_EXPIRY = Duration.days(30)

/**
 * What pressing a button came to: its action, or why there is none.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Taken =
  | { readonly _tag: "Action"; readonly action: TelegramAction }
  | { readonly _tag: "Expired" }
  | { readonly _tag: "Used" }
  | { readonly _tag: "Unknown" }

/**
 * Telegram returns a short random id. Only a row belonging to the linked user can authorize a move.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TelegramActions extends Context.Service<TelegramActions, {
  /** Keeps `action` for the user and answers the button that presses it, labelled `label`. */
  readonly button: (
    userId: UserId,
    action: TelegramAction,
    label: string,
    options?: { readonly windowEnds?: DateTime.Utc | undefined; readonly style?: ChatUi.ButtonStyle | undefined }
  ) => Effect.Effect<ChatUi.Button>
  /**
   * The action behind the user's button `id`. A single-use one is marked used in the same statement, so a double tap
   * or an update Telegram sends again runs the move once.
   */
  readonly take: (userId: UserId, id: string) => Effect.Effect<Taken>
  /** Deletes rows expired more than 30 days ago; how many. */
  readonly sweep: Effect.Effect<number>
}>()("@envoyos/tide-server/TelegramActions") {
  static readonly layer = Layer.effect(
    TelegramActions,
    Effect.gen(function*() {
      const db = yield* Database
      const owner = (userId: UserId) => userId as `user_${string}`

      const button = Effect.fn("TelegramActions.button")(function*(
        userId: UserId,
        action: TelegramAction,
        label: string,
        options?: { readonly windowEnds?: DateTime.Utc | undefined; readonly style?: ChatUi.ButtonStyle | undefined }
      ) {
        const now = yield* DateTime.now
        const id = actionIdFrom(randomBytes(8))
        yield* db.insert(telegramActions).values({
          userId: owner(userId),
          id,
          action,
          expiresAt: actionExpiresAt(action, now, options?.windowEnds ?? null),
          usedAt: null,
          createdAt: now
        }).pipe(Effect.orDie)
        return ActionButtons[ACTION_BUTTONS[action._tag]].of(id, {
          label,
          ...(options?.style === undefined ? {} : { style: options.style })
        })
      })

      const take = Effect.fn("TelegramActions.take")(function*(userId: UserId, id: string) {
        const now = yield* DateTime.now
        const mine = and(eq(telegramActions.userId, owner(userId)), eq(telegramActions.id, id))
        const [row] = yield* db.select().from(telegramActions).where(mine).pipe(Effect.orDie)
        if (row === undefined) return { _tag: "Unknown" } as const
        if (!DateTime.isGreaterThan(row.expiresAt, now)) return { _tag: "Expired" } as const
        if (!SINGLE_USE.has(row.action._tag)) return { _tag: "Action", action: row.action } as const

        const claimed = yield* db.update(telegramActions).set({ usedAt: now }).where(
          and(mine, isNull(telegramActions.usedAt))
        ).returning({ id: telegramActions.id }).pipe(Effect.orDie)
        return claimed.length === 0 ? { _tag: "Used" } as const : { _tag: "Action", action: row.action } as const
      })

      const sweep = Effect.gen(function*() {
        const before = DateTime.subtractDuration(yield* DateTime.now, KEPT_AFTER_EXPIRY)
        const deleted = yield* db.delete(telegramActions).where(lt(telegramActions.expiresAt, before))
          .returning({ id: telegramActions.id }).pipe(Effect.orDie)
        return deleted.length
      }).pipe(Effect.withSpan("TelegramActions.sweep"))

      return TelegramActions.of({ button, take, sweep })
    })
  )
}

/**
 * Telegram's buttons expired a month ago, deleted daily.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ActionsSweepCron = measuredCron({
  name: "telegram.actionsSweep",
  cron: Cron.parseUnsafe("45 4 * * *"),
  execute: TelegramActions.use((actions) => Effect.asVoid(actions.sweep)),
  skipIfOlderThan: Duration.hours(6)
})
