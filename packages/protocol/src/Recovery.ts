/**
 * Owner-readable backup evidence. The offline archive and decryption material stay private.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Stable measurements shared by the owner dashboard and the operator.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecoverySummary = Schema.Record(Schema.String, Schema.Number)

/**
 * Vault services whose records have no dedicated way back after a restore suspends them. The owner reviews and resumes
 * each one in bulk. The others return through their own flows: integrations through restore review or a reconnect,
 * AI through its enable toggle, and API clients, notification channels and webhooks through their screens.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ResumableService = Schema.Literals([
  "agent",
  "approval",
  "memory",
  "sync",
  "tool-flow",
  "tool-input",
  "program"
])

/**
 * How many of the owner's records a restore left suspended in one resumable service.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SuspendedService = Schema.Struct({ service: ResumableService, suspended: Schema.Int })

/**
 * Resume every suspended record of one service. `count` is the number the owner reviewed, so a record suspended after
 * the review is never resumed unseen.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ServiceResume = Schema.Struct({
  service: ResumableService,
  count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
})

/**
 * The service a resume reopened and how many records it resumed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ServiceResumed = Schema.Struct({ service: ResumableService, resumed: Schema.Int })
