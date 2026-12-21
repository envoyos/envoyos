/**
 * Failures of the restored-instance isolation steps.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Data } from "effect"

/**
 * Only fixed failure categories may reach the operator log.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RecoveryError extends Data.TaggedError("RecoveryError")<{
  readonly reason: "Isolation" | "Review" | "Conflict"
}> {}
