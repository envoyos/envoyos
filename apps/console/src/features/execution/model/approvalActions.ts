/**
 * Copy and availability of the owner's decisions on one approval request.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Approval } from "./approval.ts"

const pending = (approval: Approval) => approval.status.toLowerCase() === "pending"

/**
 * Approve or reject a pending request. A decided request has no actions.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const approvalActions = {
  approve: { label: "Approve", receipt: "Request approved", danger: false, available: pending },
  reject: { label: "Reject", receipt: "Request rejected", danger: true, available: pending }
} satisfies Record<string, RecordAction<Approval>>

/**
 * Whether a pending request is past its deadline. Core keeps it listed but refuses a decision on it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const expired = (approval: Approval, now: number) => pending(approval) && approval.expires <= now
