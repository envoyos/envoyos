/**
 * Maps the failures of jobs, events and schedules to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { EventError } from "@envoyos/events/Events"
import { Conflict, Forbidden, Invalid, Missing, Unavailable } from "@envoyos/sdk/Errors"
import { JobError } from "@envoyos/workflows/Jobs"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { absurd } from "effect"

/**
 * Maps the shared reason vocabulary of `JobError`, `EventError` and `ScheduleError`.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const job = (error: unknown) => {
  if (!(error instanceof JobError || error instanceof EventError || error instanceof ScheduleError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Denied":
      return new Forbidden()
    case "Missing":
      return new Missing()
    case "Busy":
      return new Unavailable()
    case "Conflict":
    case "Expired":
      return new Conflict()
    default:
      return absurd<never>(error)
  }
}
