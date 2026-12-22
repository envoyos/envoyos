/**
 * The status kind of every run, journal step and worker policy state. Each table is exhaustive over its literal
 * type, so a new server state fails to compile until it has a tone and icon.
 * @stability unstable
 * @since 0.0.1
 */
import type { runJournal, runStatus, workerPolicy } from "@envoyos/protocol/Workflows"
import type { StatusKind } from "@envoyos/ui/status"

/**
 * A run status's kind. A stopping run waits rather than fails, and a reconciling run needs the owner's check.
 *
 * ```ts
 * import { runStatusKinds } from "./features/execution/model/statusKinds.ts"
 *
 * runStatusKinds.cancelling // "waiting"
 * ```
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const runStatusKinds: Readonly<Record<typeof runStatus.Type, StatusKind>> = {
  queued: "waiting",
  dispatching: "running",
  waiting_capacity: "waiting",
  waiting_signal: "waiting",
  waiting_approval: "warning",
  running: "running",
  retrying: "running",
  reconciling: "warning",
  cancelling: "waiting",
  cancelled: "canceled",
  completed: "success",
  failed: "failed",
  timed_out: "failed"
}

/**
 * A journal step's kind. An uncertain provider action needs the owner's check before the run continues.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const stepStateKinds: Readonly<Record<typeof runJournal.Type["steps"][number]["state"], StatusKind>> = {
  started: "running",
  completed: "success",
  delayed: "waiting",
  retryable: "warning",
  uncertain: "warning",
  cancelled: "canceled",
  refused: "failed"
}

/**
 * A worker policy state's kind. A draining queue finishes its work, so it warns rather than fails.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const workerStateKinds: Readonly<Record<typeof workerPolicy.state.Type, StatusKind>> = {
  active: "success",
  paused: "paused",
  draining: "warning",
  stopped: "paused"
}
