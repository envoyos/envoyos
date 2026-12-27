/**
 * The worker policy dialog's values and the rules that turn them into a policy.
 * @stability unstable
 * @since 0.0.1
 */
import { workerPolicy } from "@envoyos/protocol/Workflows"
import { Schema, SchemaGetter } from "effect"

import { type WorkerPolicy, WorkerPolicyChange } from "./workerPolicy.ts"

const dayEnd = 1440

const jobs = (maximum: number, message: string) =>
  Schema.NullOr(Schema.Number).check(
    Schema.makeFilter((value) => value !== null && Number.isInteger(value) && value >= 1 && value <= maximum || message)
  )

/**
 * What the dialog's controls hold. Times are minutes after midnight, and an end of 0 is midnight at the end of the day.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WorkerPolicyFormValues = Schema.Struct({
  state: workerPolicy.state,
  concurrency: jobs(32, "Enter 1 to 32 jobs."),
  capacity: jobs(10_000, "Enter 1 to 10,000 jobs."),
  allDay: Schema.Boolean,
  start: Schema.Number,
  end: Schema.Number,
  timezone: Schema.NonEmptyString
})

/**
 * Decode the dialog's values to the policy the API takes, or encode a saved policy back to them. The revision comes
 * from the saved policy, so a change made on an older policy is refused.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { workerPolicyForm } from "./features/execution/model/workerPolicyForm.ts"
 *
 * Schema.decodeSync(workerPolicyForm(2))({
 *   state: "active", concurrency: 3, capacity: 1000, allDay: false, start: 540, end: 0, timezone: "UTC"
 * })
 * // { state: "active", revision: 2, concurrency: 3, capacity: 1000, startMinute: 540, endMinute: 1440, timezone: "UTC" }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workerPolicyForm = (revision: number) =>
  WorkerPolicyFormValues.check(
    Schema.makeFilter((values) =>
      values.allDay || values.start !== values.end || { path: ["end"], issue: "Choose an end other than the start." }
    )
  ).pipe(
    Schema.decodeTo(WorkerPolicyChange, {
      decode: SchemaGetter.transform((values) => ({
        state: values.state,
        revision,
        concurrency: Number(values.concurrency),
        capacity: Number(values.capacity),
        startMinute: values.allDay ? 0 : values.start,
        endMinute: values.allDay ? dayEnd : values.end || dayEnd,
        timezone: values.timezone
      })),
      encode: SchemaGetter.transform((policy) => ({
        state: policy.state,
        concurrency: policy.concurrency,
        capacity: policy.capacity,
        allDay: policy.startMinute === 0 && policy.endMinute === dayEnd,
        start: policy.startMinute,
        end: policy.endMinute % dayEnd,
        timezone: policy.timezone
      }))
    })
  )

/**
 * The values the dialog opens with. An all-day policy offers 09:00 to 18:00 once the owner sets hours, and a policy
 * that was never saved offers the owner's own time zone.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function workerPolicyValues(policy: WorkerPolicy, ownZone: string): typeof WorkerPolicyFormValues.Encoded {
  const allDay = policy.startMinute === 0 && policy.endMinute === dayEnd

  return {
    state: policy.state,
    concurrency: policy.concurrency,
    capacity: policy.capacity,
    allDay,
    start: allDay ? 9 * 60 : policy.startMinute,
    end: allDay ? 18 * 60 : policy.endMinute % dayEnd,
    timezone: policy.revision === 0 ? ownZone : policy.timezone
  }
}
