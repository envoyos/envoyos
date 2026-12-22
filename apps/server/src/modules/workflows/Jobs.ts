/**
 * Browser jobs require an owner session. Long polling uses the backend credential without browser cookies.
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Result, Submission, TimerCommand } from "@envoyos/sdk/Jobs"
import { cancelIn, inspectIn, submitIn } from "@envoyos/workflows/Installed"
import { timerOperation } from "@envoyos/workflows/scheduling/Timers"
import { Effect, Schema } from "effect"

const action = Schema.Union([
  TimerCommand,
  Schema.TaggedStruct("Submit", { request: Submission }),
  Schema.TaggedStruct("Inspect", {}),
  Schema.TaggedStruct("Cancel", {})
])

/**
 * Submits, inspects or cancels an installed app's job, or runs a timer operation, in the given transaction.
 * @internal
 */
export const jobsIn = Effect.fn("Installed.jobs")(
  function*(tx: Transaction, app: string, owner: string, resource: string, payload: Schema.Json) {
    const command = yield* Schema.decodeUnknownEffect(action, { onExcessProperty: "error" })(payload)

    if (command._tag !== "Submit" && command._tag !== "Inspect" && command._tag !== "Cancel") {
      return yield* timerOperation(tx, app, owner, resource, command)
    }
    if (command._tag === "Submit" && resource !== command.request.job) {
      return yield* new ServiceError({ reason: "Denied" })
    }
    if (command._tag === "Cancel") {
      yield* cancelIn(tx, app, owner, resource)
      return true
    }

    const row = command._tag === "Submit"
      ? yield* submitIn(tx, app, owner, command.request)
      : yield* inspectIn(tx, app, owner, resource)

    return yield* Schema.decodeUnknownEffect(Result)(row)
  },
  Effect.catchTag("ScheduleError", (error) => new ServiceError({ reason: error.reason })),
  Effect.catchTag("JobError", (error) => new ServiceError({
    reason: error.reason === "Busy" ? "Limited" : error.reason === "Expired" ? "Conflict" : error.reason
  }))
)

/**
 * Runs an installed app's job command in its own transaction.
 * @internal
 */
export const jobs = Effect.fnUntraced(function*(app: string, owner: string, resource: string, payload: Schema.Json) {
  return yield* (yield* Database).transaction((tx) => jobsIn(tx, app, owner, resource, payload))
})
