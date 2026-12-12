import type { UserId } from "@envoyos/tide-domain/Ids"
import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { TelegramLinks } from "../telegram/TelegramLinks.ts"
import { Alerts } from "./Alerts.ts"
import { DriftAlerts } from "./DriftAlerts.ts"

// Each linked user in turn, a few at once; one user's failure is logged and never stops the rest.
const forEachLinked = Effect.fnUntraced(
  function*(alert: string, run: (alerts: Alerts["Service"], userId: UserId) => Effect.Effect<number>) {
    const alerts = yield* Alerts
    const users = yield* (yield* TelegramLinks).linkedUsers
    yield* Effect.forEach(users, (userId) =>
      run(alerts, userId).pipe(
        Effect.catchCause((cause) => Effect.logError("An alert failed for a user", { alert, userId }, cause))
      ), { concurrency: 4, discard: true })
  }
)

/**
 * The morning brief, looked for every 15 minutes (it goes once each user's clock passes their time).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const BriefCron = measuredCron({
  name: "alerts.brief",
  cron: Cron.parseUnsafe("*/15 * * * *"),
  execute: forEachLinked("brief", (alerts, userId) => alerts.brief(userId)),
  skipIfOlderThan: Duration.minutes(10)
})

/**
 * Check every quarter hour so Sunday at 10:00 also works in zones offset by 15 or 30 minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ProposalsCron = measuredCron({
  name: "telegram.proposals",
  cron: Cron.parseUnsafe("*/15 * * * *"),
  execute: forEachLinked("proposals", (alerts, userId) => alerts.proposals(userId)),
  skipIfOlderThan: Duration.minutes(10)
})

/**
 * Milestones, hourly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ResultsAlertsCron = measuredCron({
  name: "alerts.results",
  cron: Cron.parseUnsafe("20 * * * *"),
  execute: forEachLinked("results", (alerts, userId) => alerts.milestones(userId)),
  skipIfOlderThan: Duration.minutes(30)
})

/**
 * The capture nudge, looked for every 30 minutes in the evening of each user's day.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CaptureNudgeCron = measuredCron({
  name: "alerts.captureNudge",
  cron: Cron.parseUnsafe("10,40 * * * *"),
  execute: forEachLinked("captureNudge", (alerts, userId) => alerts.captureNudge(userId)),
  skipIfOlderThan: Duration.minutes(15)
})

/**
 * X's changes (an operation tide can't read, read again, or requests it doesn't know), every 15 minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const XChangedCron = measuredCron({
  name: "alerts.xChanged",
  cron: Cron.parseUnsafe("7,22,37,52 * * * *"),
  execute: Effect.gen(function*() {
    const drift = yield* DriftAlerts
    const users = yield* (yield* TelegramLinks).linkedUsers
    yield* Effect.forEach(users, (userId) =>
      drift.xChanged(userId).pipe(
        Effect.catchCause((cause) =>
          Effect.logError("An alert failed for a user", { alert: "xChanged", userId }, cause)
        )
      ), { concurrency: 4, discard: true })
  }),
  skipIfOlderThan: Duration.minutes(10)
})
