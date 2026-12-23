/**
 * Copy and availability of the owner's actions on one automation run.
 * @stability unstable
 * @since 0.0.1
 */
import type { Inventory } from "@envoyos/protocol/Automation"

import type { RecordAction } from "../../../lib/recordAction.ts"

/**
 * One recent automation run.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AutomationRun = typeof Inventory.Type["recent"][number]

const awaiting = (run: AutomationRun) => run.state === "approval"

/**
 * Approve or reject a run waiting at an approval step, or retry a failed step. Each confirms first, and a retry warns
 * that it can repeat the step's action.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const automationActions = {
  approve: {
    label: "Approve",
    question: "Approve this step?",
    receipt: "Step approved",
    danger: false,
    available: awaiting
  },
  reject: {
    label: "Reject",
    question: "Reject this step?",
    receipt: "Step rejected",
    danger: true,
    available: awaiting
  },
  replay: {
    label: "Retry step",
    question: "Retry this step?",
    receipt: "Step retry requested",
    danger: true,
    available: (run) => run.state === "failed"
  }
} satisfies Record<string, RecordAction<AutomationRun>>
