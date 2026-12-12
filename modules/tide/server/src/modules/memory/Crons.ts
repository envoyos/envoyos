import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { Memory } from "./Memory.ts"

/**
 * Temporary facts past their time and proposals untouched for 30 days retired, hourly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MemoryExpiryCron = measuredCron({
  name: "memory.expire",
  cron: Cron.parseUnsafe("50 * * * *"),
  execute: Memory.use((memory) => Effect.asVoid(memory.expire)),
  skipIfOlderThan: Duration.minutes(30)
})
