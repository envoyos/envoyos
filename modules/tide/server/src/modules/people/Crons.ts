import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { PeopleStats } from "./PeopleStats.ts"

/**
 * People stats recomputed whole once a night on each user's clock, looked for hourly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const PeopleStatsCron = measuredCron({
  name: "people.stats",
  cron: Cron.parseUnsafe("40 * * * *"),
  execute: PeopleStats.use((stats) => Effect.asVoid(stats.sweep)),
  skipIfOlderThan: Duration.minutes(30)
})
