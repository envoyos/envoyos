/**
 * Labels and availability for machine actions.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Machine } from "./machine.ts"

/**
 * Drain stops new jobs on a machine. Resume returns it to service. A revoked machine has neither.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machineActions = {
  drain: {
    label: "Stop new jobs",
    receipt: "The machine finishes its jobs and takes no new ones",
    danger: false,
    available: (machine) => !machine.revoked && !machine.draining
  },
  enable: {
    label: "Take jobs again",
    receipt: "The machine takes jobs again",
    danger: false,
    available: (machine) => !machine.revoked && machine.draining
  }
} satisfies Record<string, RecordAction<Machine>>
