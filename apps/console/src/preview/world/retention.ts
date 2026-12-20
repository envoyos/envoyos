/**
 * Sample retention policy and last pass for the preview, with one failed and two unfinished targets.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionStatus } from "@envoyos/api/Workspace"
import { defaultRetention } from "@envoyos/protocol/Retention"

type Status = typeof RetentionStatus.Type

/**
 * Build the retention status a fresh preview tab starts with.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function retentionWorld(now: number): Status {
  const ranAt = now - 17 * 60000
  const run = (target: string, category: Status["runs"][number]["category"], deleted: number) => ({
    target,
    category,
    ranAt,
    deleted,
    complete: true,
    failure: null
  })

  return {
    policy: { ...defaultRetention, activity: 14 },
    revision: 3,
    defaults: defaultRetention,
    fixed: [
      { target: "core.idempotency", days: 7 },
      { target: "workflows.steps", days: 30 },
      { target: "core.shares", days: 0 },
      { target: "core.share_sessions", days: 1 },
      { target: "identity.expired", days: 1 },
      { target: "core.security_limits", days: 1 },
      { target: "integrations.setups", days: 1 },
      { target: "mcp.expired", days: 1 },
      { target: "notifications.expired", days: 1 },
      { target: "notifications.telegram_updates", days: 2 },
      { target: "storage.uploads", days: 30 },
      { target: "storage.moves", days: 30 },
      { target: "storage.expireTemporary", days: 0 },
      { target: "storage.expireUploads", days: 0 },
      { target: "storage.releaseNative", days: 1 / 24 },
      { target: "storage.sweepOrphans", days: 0 },
      { target: "storage.checkUsage", days: 0 }
    ],
    runs: [
      run("events.outbox", "activity", 1204),
      run("webhooks.deliveries", "activity", 86),
      { ...run("integrations.executions", "activity", 500), complete: false },
      run("workflows.runs", "runs", 42),
      run("agents.runs", "runs", 7),
      run("ai.requests", "usage", 0),
      { ...run("telemetry.incidents", "incidents", 0), complete: false, failure: "EffectDrizzleQueryError" },
      run("audit", "audit", 0),
      run("storage.reclaimBlobs", "files", 23),
      run("storage.purgeRows", "files", 9),
      run("core.idempotency", "fixed", 318),
      run("identity.expired", "fixed", 12),
      run("storage.expireTemporary", "fixed", 4),
      run("storage.expireUploads", "fixed", 2),
      run("storage.releaseNative", "fixed", 0),
      { ...run("storage.sweepOrphans", "fixed", 0), complete: false },
      run("storage.checkUsage", "fixed", 0)
    ]
  }
}
