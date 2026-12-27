/**
 * What the Updates page says and may ask about one app's next version.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent, Managed, Request } from "@envoyos/protocol/Agent"
import { type Candidate, updateAttempts, type UpdateHold, type Updates } from "@envoyos/protocol/Updates"

type Item = typeof Candidate.Type

// Why an update waits for the owner. The first three stop it until something else is done.
const holds: Readonly<Record<typeof UpdateHold.Type["code"], string>> = {
  Unhealthy: "Start the app first.",
  Platform: "Update EnvoyOS first.",
  SchemaIncompatible: "It can’t update from the version you have.",
  Pinned: "You keep the version you have.",
  SchemaChanged: "It changes how the app stores data.",
  Database: "It changes how the app uses the database.",
  Network: "It changes where the app connects.",
  Permissions: "It changes what the app may do.",
  Settings: "It has new settings.",
  Links: "It changes how the app works with others.",
  Changes: "It needs your OK."
}

const blockers = new Set<string>(["Unhealthy", "Platform", "SchemaIncompatible"])

/**
 * Whether the owner can approve `item` now.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const canUpdate = (item: Item) => !item.blocked || !blockers.has(item.blocked.code)

/**
 * One line about `item`: what went wrong last time, what it waits for, or nothing.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function updateNote(item: Item, failures: typeof Updates.Type["failures"]) {
  const failure = failures.find((row) => row.digest === item.digest)
  if (failure) {
    return failure.attempts >= updateAttempts
      ? "Stopped after " + failure.attempts + " tries. " + failure.message
      : "The last try failed. " + failure.message
  }

  return item.blocked ? holds[item.blocked.code] : undefined
}

/**
 * A version of an installed app the owner can switch to, newer or older, and the host request that reviews it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface VersionChange {
  readonly slug: string
  readonly kind: "update" | "rollback"
  readonly version: string
  readonly digest: string
  readonly notes: string
  readonly review: typeof Request.Type
}

const labelOf = (app: typeof Managed.Type) => new URL(app.origin).hostname.split(".")[0] ?? app.slug

/**
 * The move of `app` to the version in `item`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const updateTo = (app: typeof Managed.Type, item: Item): VersionChange => ({
  slug: app.slug,
  kind: "update",
  version: item.version,
  digest: item.digest,
  notes: item.notes,
  review: { action: "review", source: "update:" + item.digest, grants: item.grants, label: labelOf(app) }
})

/**
 * The move of `app` back to the version before its last update, when the host kept one.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function rollbackOf(app: typeof Managed.Type): VersionChange | undefined {
  const { rollback } = app
  if (!rollback) return undefined

  return {
    slug: app.slug,
    kind: "rollback",
    version: rollback.version,
    digest: rollback.digest,
    notes: "",
    review: { action: "review", source: "review:" + rollback.digest, grants: rollback.grants, label: labelOf(app) }
  }
}

/**
 * The host's answer to a reviewed version change, once it is ready.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const reviewOf = (host: typeof Agent.Type | null | undefined, change: VersionChange) =>
  host?.review?.slug === change.slug && host.review.digest === change.digest ? host.review : undefined
