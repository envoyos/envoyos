import type { ReminderId, UserId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as DurableClock from "effect/workflow/DurableClock"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { DeliverReminder } from "./DeliverReminder.ts"
import { Reminders } from "./Reminders.ts"

// Quiet hours or a pause can push a reminder back a few times (the user changes them while it sleeps); past this
// many it is dropped rather than looping.
const MAX_WAITS = 6

// Telegram down: tried again for about an hour before the reminder is given up.
const RETRY = { schedule: Schedule.exponential(Duration.seconds(10)), times: 8 }

const Delivered = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal("Sent") }),
  Schema.Struct({ _tag: Schema.Literal("Gone") }),
  Schema.Struct({ _tag: Schema.Literal("Later"), at: Schema.Number })
])

/**
 * `DeliverReminder`'s handler: sleep until the slot, send, and sleep again while quiet hours or a pause say wait.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DeliverReminderLive = DeliverReminder.toLayer(Effect.fnUntraced(function*({ reminderId, userId }) {
  const reminders = yield* Reminders
  const user = userId as UserId
  const id = reminderId as ReminderId

  const slot = yield* Activity.make({
    name: "slot",
    success: Schema.NullOr(Schema.Number),
    execute: Effect.map(reminders.slot(user, id), (at) => at === null ? null : at.epochMilliseconds)
  })
  if (slot === null) return

  let wake = slot
  for (let wait = 0; wait < MAX_WAITS; wait++) {
    const now = yield* DateTime.now
    yield* DurableClock.sleep({
      name: `wait-${wait}`,
      duration: Duration.millis(Math.max(0, wake - now.epochMilliseconds))
    })
    const delivered = yield* Activity.make({
      name: `deliver-${wait}`,
      success: Delivered,
      execute: reminders.deliver(user, id).pipe(
        Effect.map((delivery) =>
          delivery._tag === "Later" ? { _tag: "Later", at: delivery.at.epochMilliseconds } as const : delivery
        ),
        Effect.retry(RETRY),
        Effect.orElseSucceed(() => ({ _tag: "Gone" }) as const)
      )
    })
    if (delivered._tag !== "Later") return
    wake = delivered.at
  }
}, measuredWorkflow("DeliverReminder")))
