import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { TelegramLinks } from "../telegram/TelegramLinks.ts"
import { Cycles } from "./Cycles.ts"
import { LightRefresh } from "./LightRefresh.ts"

/**
 * A missed cycle told on Telegram, checked every 30 minutes for each linked user; once told, the server runs its light
 * refresh for users who turned the fallback on.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MissedCyclesCron = measuredCron({
  name: "cycles.missed",
  cron: Cron.parseUnsafe("15,45 * * * *"),
  execute: Effect.gen(function*() {
    const cycles = yield* Cycles
    const refresh = yield* LightRefresh
    const users = yield* (yield* TelegramLinks).linkedUsers
    // One user's failure is logged and never stops the rest.
    yield* Effect.forEach(users, (userId) =>
      cycles.missed(userId).pipe(
        Effect.flatMap((told) => told > 0 ? refresh.run(userId) : Effect.void),
        Effect.catchCause((cause) =>
          Effect.logError("An alert failed for a user", { alert: "missedCycle", userId }, cause)
        )
      ), { concurrency: 4, discard: true })
  }),
  skipIfOlderThan: Duration.minutes(15)
})
