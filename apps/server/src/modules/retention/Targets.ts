/**
 * Every table that grows with use, with the window that bounds it. Adding a growing table means one prune function in
 * its owning package and one row here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Agents from "@envoyos/agents/Retention"
import { pruneRequests, pruneUsageDays } from "@envoyos/ai/Retention"
import { type Prune, pruneIdempotency } from "@envoyos/database/Retention"
import { idempotencyTtl } from "@envoyos/database/schema/Idempotency"
import { pruneAutomations, pruneEvents } from "@envoyos/events/Retention"
import * as Identity from "@envoyos/identity/Retention"
import * as Integrations from "@envoyos/integrations/Retention"
import * as Webhooks from "@envoyos/integrations/webhooks/Retention"
import * as Mcp from "@envoyos/mcp/Retention"
import * as Notifications from "@envoyos/notifications/Retention"
import type { RetentionCategory } from "@envoyos/protocol/Retention"
import * as Sharing from "@envoyos/sharing/Retention"
import * as Storage from "@envoyos/storage/maintenance/Retention"
import { checkUsage } from "@envoyos/storage/uploads/Quota"
import { pruneIncidents } from "@envoyos/telemetry/incidents/Retention"
import * as Workflows from "@envoyos/workflows/Retention"

import { pruneLimits } from "../../platform/ratelimit/Retention.ts"

const day = 86_400_000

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
  { name: "webhooks.receipts", category: "activity", prune: Webhooks.pruneReceipts },
  { name: "webhooks.deliveries", category: "activity", prune: Webhooks.pruneDeliveries },
  { name: "integrations.executions", category: "activity", prune: Integrations.pruneExecutions },
  { name: "notifications.occurrences", category: "activity", prune: Notifications.pruneOccurrences },
  { name: "notifications.receipts", category: "activity", prune: Notifications.pruneReceipts },
  { name: "mcp.invocations", category: "activity", prune: Mcp.pruneInvocations },
  { name: "events.automations", category: "runs", prune: pruneAutomations },
  { name: "workflows.runs", category: "runs", prune: Workflows.pruneRuns },
  { name: "workflows.occurrences", category: "runs", prune: Workflows.pruneOccurrences },
  { name: "workflows.tool_runs", category: "runs", prune: Workflows.pruneToolRuns },
  { name: "agents.runs", category: "runs", prune: Agents.pruneRuns },
  { name: "ai.requests", category: "usage", prune: pruneRequests },
  { name: "ai.usage_days", category: "usage", prune: pruneUsageDays },
  { name: "telemetry.incidents", category: "incidents", prune: pruneIncidents },
  { name: "audit", category: "audit", prune: Identity.pruneAudit },
  // Fixed windows: protocol and security lifetimes, not owner choices.
  { name: "core.idempotency", category: idempotencyTtl, prune: pruneIdempotency },
  { name: "workflows.steps", category: 30 * day, prune: Workflows.expireSteps },
  { name: "core.shares", category: 0, prune: Sharing.expireShares },
  { name: "core.share_sessions", category: day, prune: Sharing.pruneSessions },
  { name: "identity.expired", category: day, prune: Identity.pruneExpired },
  { name: "core.security_limits", category: day, prune: pruneLimits },
  { name: "integrations.setups", category: day, prune: Integrations.pruneSetups },
  { name: "mcp.expired", category: day, prune: Mcp.pruneExpired },
  { name: "notifications.expired", category: day, prune: Notifications.pruneExpired },
  { name: "notifications.telegram_updates", category: 2 * day, prune: Notifications.pruneUpdates },
  { name: "storage.uploads", category: 30 * day, prune: Storage.pruneUploads },
  { name: "storage.moves", category: 30 * day, prune: Storage.pruneMoves },
  // Not a prune: recounts a sample of quota counters each pass and repairs drift.
  { name: "storage.checkUsage", category: 0, prune: checkUsage }
]
