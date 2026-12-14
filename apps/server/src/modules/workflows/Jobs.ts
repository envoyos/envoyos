/**
 * Browser jobs require an owner session. Long polling uses the backend credential without browser cookies.
 * @stability unstable
 * @since 0.0.1
 */
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Result, Submission } from "@envoyos/sdk/Jobs"
import { cancel, inspect, submit } from "@envoyos/workflows/Installed"
import { Effect, Schema } from "effect"

const action = Schema.Union([
  Schema.TaggedStruct("Submit", { request: Submission }),
  Schema.TaggedStruct("Inspect", {}),
  Schema.TaggedStruct("Cancel", {})
])

/** @internal */
export const jobs = Effect.fn("Installed.jobs")(
  function*(app: string, owner: string, resource: string, payload: Schema.Json) {
    const command = yield* Schema.decodeUnknownEffect(action, { onExcessProperty: "error" })(payload)

    if (command._tag === "Submit" && resource !== command.request.job) {
      return yield* new ServiceError({ reason: "Denied" })
    }
    if (command._tag === "Cancel") {
      yield* cancel(app, owner, resource)
      return true
    }

    const row = command._tag === "Submit"
      ? yield* submit(app, owner, command.request)
      : yield* inspect(app, owner, resource)

    return yield* Schema.decodeUnknownEffect(Result)(row)
  },
  Effect.catchTag("JobError", (error) => new ServiceError({
    reason: error.reason === "Busy" ? "Limited" : error.reason === "Expired" ? "Conflict" : error.reason
  }))
)
