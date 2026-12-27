/**
 * Retention form rules: owner-facing names, day checks and the change Console sends.
 * @stability unstable
 * @since 0.0.1
 */
import type { RetentionChange, RetentionStatus } from "@envoyos/api/Workspace"
import {
  retentionCategories,
  type RetentionCategory,
  retentionLimits,
  RetentionPolicy
} from "@envoyos/protocol/Retention"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { Option, Schema } from "effect"

type Runs = typeof RetentionStatus.Type["runs"]

// Validation messages are built inside a schema filter, outside React, so they use the default settings.
const format = makeFormat(defaultFormatSettings)

/**
 * Owner-facing name of each category.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const categoryNames: Record<RetentionCategory, string> = {
  activity: "Activity",
  runs: "Runs",
  usage: "AI usage",
  audit: "Audit log",
  files: "Deleted files"
}

/**
 * What each category holds, in one line.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const categoryHints: Record<RetentionCategory, string> = {
  activity: "Events, webhooks and notifications",
  runs: "Workflows, automations and agents",
  usage: "AI requests and daily totals",
  audit: "Who changed what",
  files: "How long you can get a file back"
}

/**
 * Owner-facing name of each retention target. A target missing here shows its registry name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const targetNames: Readonly<Record<string, string>> = {
  "events.outbox": "Events",
  "webhooks.receipts": "Webhook receipts",
  "webhooks.deliveries": "Webhook deliveries",
  "integrations.executions": "Integration actions",
  "notifications.occurrences": "Notifications sent",
  "notifications.receipts": "Notification receipts",
  "mcp.invocations": "MCP tool calls",
  "notifications.inbox": "Read inbox items",
  "mcp.clients": "Expired MCP clients",
  "events.automations": "Automation runs",
  "workflows.runs": "Workflow runs",
  "workflows.occurrences": "Scheduled workflow starts",
  "workflows.tool_runs": "Workflow tool calls",
  "agents.runs": "Agent runs",
  "workflows.schedules": "Deleted schedules",
  "ai.requests": "AI requests",
  "ai.usage_days": "Daily AI usage",
  "knowledge.evaluations": "Knowledge evaluation reports",
  audit: "Audit log",
  "storage.reclaimBlobs": "Space used by deleted files",
  "storage.purgeRows": "Records of deleted files",
  "core.idempotency": "Retry keys",
  "identity.anonymous_denies": "Refused anonymous requests",
  "workflows.steps": "Workflow step content",
  "core.shares": "Expired and revoked shares",
  "core.share_sessions": "Share visitor sessions",
  "identity.expired": "Expired sign-ins and codes",
  "core.security_limits": "Rate limit counters",
  "integrations.setups": "Unfinished integration setups",
  "mcp.expired": "Expired MCP sign-ins",
  "notifications.expired": "Expired notification codes",
  "storage.handoffs": "Expired file handoffs",
  "core.intents": "Expired open and share requests",
  "notifications.telegram_updates": "Telegram updates",
  "storage.uploads": "Finished uploads",
  "storage.moves": "Finished file moves",
  "storage.expireTemporary": "Expired temporary files",
  "knowledge.models": "Old knowledge index versions",
  "storage.expireUploads": "Abandoned uploads",
  "storage.releaseNative": "Interrupted file writes",
  "storage.sweepOrphans": "Leftover files in storage",
  "storage.checkUsage": "Storage usage check"
}

/**
 * How often a fixed target runs, for the ones that keep no window. The others read from their window in days.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const targetSchedules: Readonly<Record<string, string>> = {
  "storage.sweepOrphans": "Checked weekly",
  "storage.checkUsage": "Checked hourly",
  "workflows.schedules": "Checked hourly"
}

/**
 * The form's values. `null` is an empty field.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RetentionDraft {
  readonly days: Readonly<Record<RetentionCategory, number | null>>
  readonly forever: boolean
}

/**
 * Start the form from a saved policy. Audit kept forever shows its minimum, so turning the switch off offers a valid
 * value.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function draftOf(policy: RetentionPolicy): RetentionDraft {
  const days = Object.fromEntries(
    retentionCategories.map((category) => [
      category,
      policy[category] ?? retentionLimits[category].minimum
    ])
  ) as Record<RetentionCategory, number>

  return { days, forever: policy.audit === null }
}

/**
 * Explain why a value cannot be saved, or return `undefined` when it can.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function dayError(category: RetentionCategory, days: number | null) {
  const { minimum, maximum } = retentionLimits[category]

  if (days === null) return "Enter a number of days."
  if (!Number.isInteger(days)) return "Enter whole days."
  if (days < minimum) return "Keep at least " + minimum + (minimum === 1 ? " day." : " days.")
  if (days > maximum) return "Keep at most " + format.number(maximum) + " days."

  return undefined
}

const days = (category: RetentionCategory) =>
  Schema.NullOr(Schema.Number).check(Schema.makeFilter((value) => dayError(category, value) ?? true))

/**
 * The form's validator. Audit days are checked only while the audit log is not kept forever, and that issue sits on
 * `days.audit`, so the form shows it on the field. Runs kept for less time than activity are an issue on `days.runs`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetentionFormValues = Schema.Struct({
  days: Schema.Struct({
    activity: days("activity"),
    runs: days("runs"),
    usage: days("usage"),
    files: days("files"),
    audit: Schema.NullOr(Schema.Number)
  }),
  forever: Schema.Boolean
}).check(
  Schema.makeFilter((draft) => {
    const problem = draft.forever ? undefined : dayError("audit", draft.days.audit)

    return problem === undefined || { path: ["days", "audit"], issue: problem }
  }),
  Schema.makeFilter(({ days: { activity, runs } }) =>
    activity === null || runs === null || runs >= activity ||
    { path: ["days", "runs"], issue: "Keep runs at least as long as activity." }
  )
)

/**
 * Build the whole policy from the form, or `undefined` while any field is invalid. Audit is skipped when kept forever.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function policyOf(draft: RetentionDraft): RetentionPolicy | undefined {
  const checked = retentionCategories.filter((category) => category !== "audit" || !draft.forever)
  if (checked.some((category) => dayError(category, draft.days[category]))) return undefined

  return Option.getOrUndefined(
    Schema.decodeUnknownOption(RetentionPolicy)({ ...draft.days, audit: draft.forever ? null : draft.days.audit })
  )
}

/**
 * The change to send: the whole policy with the revision the form was read at.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function changeOf(draft: RetentionDraft, revision: number): typeof RetentionChange.Type | undefined {
  const policy = policyOf(draft)

  return policy && { revision, policy }
}

/**
 * The newest cleanup: when it ran and the records it removed. `undefined` before the first one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function lastCleanup(runs: Runs) {
  if (!runs.length) return undefined

  return {
    ranAt: Math.max(...runs.map((run) => run.ranAt)),
    deleted: runs.reduce((total, run) => total + run.deleted, 0)
  }
}

/**
 * One kind of record in the full cleanup list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CleanupEntry {
  readonly target: string
  readonly name: string
  /** Days the records are kept, or `null` for ever. */
  readonly days: number | null
  readonly run: Runs[number] | undefined
}

/**
 * Everything the workspace cleans up: the kinds the policy covers, then the ones with a window that cannot change.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function cleanupEntries({ policy, fixed, runs }: typeof RetentionStatus.Type): ReadonlyArray<CleanupEntry> {
  const name = (target: string) => targetNames[target] ?? target

  return [
    ...runs.flatMap((run) =>
      run.category === "fixed"
        ? []
        : [{ target: run.target, name: name(run.target), days: policy[run.category], run }]
    ),
    ...fixed.map(({ target, days }) => ({
      target,
      name: name(target),
      days,
      run: runs.find((run) => run.target === target)
    }))
  ]
}

/**
 * Find the category an `Invalid` field names, such as `activity` or `policy.activity`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function rejectedCategory(field: string | undefined) {
  if (!field) return undefined

  return retentionCategories.find((category) => field === category || field.endsWith("." + category))
}

/**
 * Explain a refused save. `FreshSignInRequired` is answered with a sign-in link instead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function saveFailure(tag: string | undefined) {
  if (tag === "Conflict") return "Someone changed these settings. Reload to see the current values."
  if (tag === "FreshSignInRequired") return "Sign in again before changing how long history is kept."
  if (tag === "Invalid") return "A value is outside its allowed range. Check the marked field."

  return "Couldn’t save retention. Check your connection and try again."
}
