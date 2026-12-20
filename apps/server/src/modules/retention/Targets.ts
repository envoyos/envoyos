/**
 * Every table that grows with use, with the window that bounds it. Adding a growing table means one prune function in
 * its owning package and one row here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Prune } from "@envoyos/database/Retention"
import { pruneAutomations, pruneEvents } from "@envoyos/events/Retention"
import { pruneAudit } from "@envoyos/identity/Retention"
import type { RetentionCategory } from "@envoyos/protocol/Retention"

/**
 * One prune target. `category` names the owner's window for it, or holds a fixed window in milliseconds for protocol
 * and security lifetimes the owner does not choose. `name` is the stable key in `core.retention_runs` and the API.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Target {
  readonly name: string
  readonly category: RetentionCategory | number
  readonly prune: Prune<unknown>
}

/**
 * The registry the scheduled pass and `envoyos retention run` use.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const targets: ReadonlyArray<Target> = [
  { name: "events.outbox", category: "activity", prune: pruneEvents },
  { name: "events.automations", category: "runs", prune: pruneAutomations },
  { name: "audit", category: "audit", prune: pruneAudit }
]
