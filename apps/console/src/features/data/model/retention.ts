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
import { Schema } from "effect"

type Runs = typeof RetentionStatus.Type["runs"]

/**
 * Owner-facing name of each category.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const categoryNames: Record<RetentionCategory, string> = {
  activity: "Event and delivery history",
  runs: "Workflow, automation and agent runs",
  usage: "AI usage records",
  incidents: "Resolved incidents",
  audit: "Audit log",
  files: "Deleted files"
}

/**
 * The form's values. Days stay as typed so a half-entered number is not rewritten under the cursor.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RetentionDraft {
  readonly days: Readonly<Record<RetentionCategory, string>>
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
      String(policy[category] ?? retentionLimits[category].minimum)
    ])
  ) as Record<RetentionCategory, string>

  return { days, forever: policy.audit === null }
}

/**
 * Explain why a typed value cannot be saved, or return `undefined` when it can.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function dayError(category: RetentionCategory, value: string) {
  const { minimum, maximum } = retentionLimits[category]
  const days = Number(value)

  if (value.trim() === "") return "Enter a number of days."
  if (!Number.isInteger(days)) return "Enter whole days."
  if (days < minimum) return "Keep at least " + minimum + " days."
  if (days > maximum) return "Keep at most " + maximum.toLocaleString() + " days."

  return undefined
}

/**
 * Build the whole policy from the form, or `undefined` while any field is invalid. Audit is skipped when kept forever.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function policyOf(draft: RetentionDraft): RetentionPolicy | undefined {
  const policy = {
    activity: Number(draft.days.activity),
    runs: Number(draft.days.runs),
    usage: Number(draft.days.usage),
    incidents: Number(draft.days.incidents),
    files: Number(draft.days.files),
    audit: draft.forever ? null : Number(draft.days.audit)
  }
  const checked = retentionCategories.filter((category) => category !== "audit" || !draft.forever)

  if (checked.some((category) => dayError(category, draft.days[category]))) return undefined

  return Schema.is(RetentionPolicy)(policy) ? policy : undefined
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
 * The last pass for one category: when it last ran, the rows it removed and the targets that did not finish.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function lastPass(runs: Runs, category: Runs[number]["category"]) {
  const matching = runs.filter((run) => run.category === category)

  if (!matching.length) return undefined

  return {
    ranAt: Math.max(...matching.map((run) => run.ranAt)),
    deleted: matching.reduce((total, run) => total + run.deleted, 0),
    unfinished: matching.filter((run) => !run.complete || run.failure !== null)
  }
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
