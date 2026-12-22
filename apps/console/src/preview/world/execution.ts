/**
 * The execution slice: runs, workflows, schedules, approvals, queues and events. Domain B fills it; generate the
 * `heavy` history from `cast.execution.runs` instead of writing it out.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The execution slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ExecutionSlice {
  readonly runs: ReadonlyArray<Served<"execution", "inspect">>
}

/**
 * Build the execution slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const execution = (_cast: Cast, _now: number): ExecutionSlice => ({
  runs: []
})
