/**
 * The worker policy dialog's values and the rules that turn them into a policy.
 * @stability unstable
 * @since 0.0.1
 */
import { workerPolicy } from "@envoyos/protocol/Workflows"
import { DateTime, Option, Schema, SchemaGetter } from "effect"

import { type WorkerPolicy, WorkerPolicyChange } from "./workerPolicy.ts"

const startPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const endPattern = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/

/**
 * Minutes since midnight as `HH:MM`.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function clock(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0")
}

const minutes = (value: string) => {
  const [hours, minute] = value.split(":")

  return Number(hours) * 60 + Number(minute)
}

const whole = (minimum: number, maximum: number, message: string) =>
  Schema.String.check(Schema.makeFilter((text) => {
    const value = Number(text.trim())

    return /^[0-9]+$/.test(text.trim()) && value >= minimum && value <= maximum || message
  }))

const time = (pattern: RegExp, message: string) =>
  Schema.String.check(Schema.makeFilter((text) => pattern.test(text) || message))

const timezone = Schema.String.check(
  Schema.makeFilter((text) =>
    Option.isSome(DateTime.zoneMakeNamed(text.trim())) || "Enter a time zone such as America/New_York."
  )
)

/**
 * What the dialog's inputs hold. Counts and times are text, as typed.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WorkerPolicyFormValues = Schema.Struct({
  state: workerPolicy.state,
  concurrency: whole(1, 32, "Enter 1 to 32 jobs."),
  capacity: whole(1, 10_000, "Enter 1 to 10,000 jobs."),
  start: time(startPattern, "Enter a time as HH:MM."),
  end: time(endPattern, "Enter a time as HH:MM, or 24:00 for midnight."),
  timezone
})

/**
 * Decode the dialog's values to the policy the API takes, or encode a saved policy back to them. The revision comes
 * from the saved policy, so a change made on an older policy is refused.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { workerPolicyForm } from "./features/execution/model/workerPolicyForm.ts"
 *
 * const form = workerPolicyForm(2)
 * Schema.decodeSync(form)({
 *   state: "active", concurrency: "3", capacity: "1000", start: "09:00", end: "17:30", timezone: "UTC"
 * })
 * // { state: "active", revision: 2, concurrency: 3, capacity: 1000, startMinute: 540, endMinute: 1050, timezone: "UTC" }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workerPolicyForm = (revision: number) =>
  WorkerPolicyFormValues.check(
    Schema.makeFilter((values) =>
      values.start !== values.end || { path: ["end"], issue: "Choose an end time different from the start." }
    )
  ).pipe(
    Schema.decodeTo(WorkerPolicyChange, {
      decode: SchemaGetter.transform((values) => ({
        state: values.state,
        revision,
        concurrency: Number(values.concurrency),
        capacity: Number(values.capacity),
        startMinute: minutes(values.start),
        endMinute: minutes(values.end),
        timezone: values.timezone.trim()
      })),
      encode: SchemaGetter.transform((policy) => ({
        state: policy.state,
        concurrency: String(policy.concurrency),
        capacity: String(policy.capacity),
        start: clock(policy.startMinute),
        end: clock(policy.endMinute),
        timezone: policy.timezone
      }))
    })
  )

/**
 * The values the dialog opens with. A policy that was never saved runs in UTC, so its first save offers the owner's
 * own time zone.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function workerPolicyValues(policy: WorkerPolicy, ownZone: string): typeof WorkerPolicyFormValues.Encoded {
  return {
    state: policy.state,
    concurrency: String(policy.concurrency),
    capacity: String(policy.capacity),
    start: clock(policy.startMinute),
    end: clock(policy.endMinute),
    timezone: policy.revision === 0 ? ownZone : policy.timezone
  }
}
