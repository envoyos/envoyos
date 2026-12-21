/**
 * The one grouping of run statuses that Queues, the run actions and the status chart share.
 * @stability unstable
 * @since 0.0.1
 */
import type { runStatus } from "@envoyos/protocol/Workflows"

/**
 * A run status as the server reports it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RunStatus = typeof runStatus.Type

/**
 * Runs that wait for a worker, a retry time, a signal or an owner decision.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const waitingStatuses = [
  "queued",
  "waiting_capacity",
  "waiting_signal",
  "waiting_approval",
  "retrying"
] as const satisfies ReadonlyArray<RunStatus>

/**
 * Runs a worker holds now.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const activeStatuses = [
  "dispatching",
  "running",
  "reconciling",
  "cancelling"
] as const satisfies ReadonlyArray<RunStatus>

/**
 * Runs that will not change again on their own.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const finishedStatuses = [
  "completed",
  "failed",
  "cancelled",
  "timed_out"
] as const satisfies ReadonlyArray<RunStatus>

const waiting: ReadonlySet<string> = new Set(waitingStatuses)
const active: ReadonlySet<string> = new Set(activeStatuses)
const finished: ReadonlySet<string> = new Set(finishedStatuses)

/**
 * Whether the run still waits for a worker or runs on one. Queues lists these runs.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function unfinished(status: string): boolean {
  return waiting.has(status) || active.has(status)
}

/**
 * Whether the run waits for work to start, so its age in the queue matters.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function pending(status: string): boolean {
  return waiting.has(status)
}

/**
 * Whether the owner may start the run again. A reconciling or journaled run is resolved through its journal instead.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function retryable(status: string): boolean {
  return finished.has(status) && status !== "completed"
}

/**
 * Whether the owner may cancel the run. A cancelling run is already stopping, and a reconciling run is stopped through
 * its journal.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function cancellable(status: string): boolean {
  return unfinished(status) && status !== "cancelling" && status !== "reconciling"
}
