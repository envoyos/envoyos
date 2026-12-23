/**
 * Every table that grows with use, with the window that bounds it. Adding a growing table means one prune function in
 * its owning package and one row here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Agents from "@envoyos/agents/Retention"
import { pruneEvaluations, pruneKnowledgeModels, pruneRequests, pruneUsageDays } from "@envoyos/ai/Retention"
import { pruneIntents } from "@envoyos/applications/Retention"
import type { Database } from "@envoyos/database/Database"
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
import { pruneHandoffs } from "@envoyos/storage/Handoffs"
import * as Reclaim from "@envoyos/storage/maintenance/Reclaim"
import * as Storage from "@envoyos/storage/maintenance/Retention"
import type { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import type { StorageConfig } from "@envoyos/storage/StorageConfig"
import { checkUsage } from "@envoyos/storage/uploads/Quota"
import * as Workflows from "@envoyos/workflows/Retention"

import { pruneLimits } from "../../platform/ratelimit/Retention.ts"

const hour = 3_600_000
const day = 24 * hour

/**
 * One prune target. `category` names the owner's window for it, or holds a fixed window in milliseconds for protocol
 * and security lifetimes the owner does not choose. `name` is the stable key in `core.retention_runs` and the API.
 * `remote` marks a target that removes provider objects. A dry run skips it, because a removal cannot roll back.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Target {
  readonly name: string
  readonly category: RetentionCategory | number
  readonly prune: Prune<unknown, Database | StorageProvider | StorageConfig>
  readonly remote?: true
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
  { name: "notifications.inbox", category: "activity", prune: Notifications.pruneInbox },
  // An expired client is refused everywhere. It stays one window longer, so its invocations age out first.
  { name: "mcp.clients", category: "activity", prune: Mcp.pruneClients },
  { name: "events.automations", category: "runs", prune: pruneAutomations },
  { name: "workflows.runs", category: "runs", prune: Workflows.pruneRuns },
  { name: "workflows.occurrences", category: "runs", prune: Workflows.pruneOccurrences },
  { name: "workflows.tool_runs", category: "runs", prune: Workflows.pruneToolRuns },
  { name: "agents.runs", category: "runs", prune: Agents.pruneRuns },
  // Deleted schedules have no deletion time. Each goes once its occurrences have followed their runs out.
  { name: "workflows.schedules", category: 0, prune: Workflows.pruneSchedules },
  { name: "ai.requests", category: "usage", prune: pruneRequests },
  { name: "ai.usage_days", category: "usage", prune: pruneUsageDays },
  { name: "knowledge.evaluations", category: "usage", prune: pruneEvaluations },
  { name: "audit", category: "audit", prune: Identity.pruneAudit },
  { name: "storage.reclaimBlobs", category: "files", prune: Reclaim.reclaimBlobs, remote: true },
  // Purges 7 days after the `files` window, so a reclaimed file's row outlives its bytes by a week.
  { name: "storage.purgeRows", category: "files", prune: Reclaim.purgeRows },
  // Fixed windows: protocol and security lifetimes, not owner choices.
  { name: "core.idempotency", category: idempotencyTtl, prune: pruneIdempotency },
  // Refused anonymous requests are hostile traffic, not owner history, so they keep only the database's 30-day floor.
  { name: "identity.anonymous_denies", category: 30 * day, prune: Identity.pruneAnonymousDenies },
  { name: "workflows.steps", category: 30 * day, prune: Workflows.expireSteps },
  { name: "core.shares", category: 0, prune: Sharing.expireShares },
  { name: "core.share_sessions", category: day, prune: Sharing.pruneSessions },
  { name: "identity.expired", category: day, prune: Identity.pruneExpired },
  { name: "core.security_limits", category: day, prune: pruneLimits },
  { name: "integrations.setups", category: day, prune: Integrations.pruneSetups },
  { name: "mcp.expired", category: day, prune: Mcp.pruneExpired },
  { name: "notifications.expired", category: day, prune: Notifications.pruneExpired },
  { name: "storage.handoffs", category: day, prune: pruneHandoffs },
  { name: "core.intents", category: 2 * day, prune: pruneIntents },
  { name: "notifications.telegram_updates", category: 2 * day, prune: Notifications.pruneUpdates },
  { name: "storage.uploads", category: 30 * day, prune: Storage.pruneUploads },
  { name: "storage.moves", category: 30 * day, prune: Storage.pruneMoves },
  { name: "storage.expireTemporary", category: 0, prune: Reclaim.expireTemporary },
  // Keeps the two newest configurations of each knowledge index, whatever their age.
  { name: "knowledge.models", category: 0, prune: pruneKnowledgeModels },
  { name: "storage.expireUploads", category: 0, prune: Reclaim.expireUploads, remote: true },
  // The write timeout of a native object. A reservation still pending after it belongs to a crashed write.
  { name: "storage.releaseNative", category: hour, prune: Reclaim.releaseNative, remote: true },
  // Lists every location once a week, in the hour `isSweepHour` names, and does nothing in the others.
  { name: "storage.sweepOrphans", category: 0, prune: Reclaim.sweepOrphans, remote: true },
  // Not a prune: recounts a sample of quota counters each pass and repairs drift.
  { name: "storage.checkUsage", category: 0, prune: checkUsage }
]
