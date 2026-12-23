/**
 * Discovery describes why an operation is unavailable. Authorization still happens at execution.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"

/**
 * Namespaced operation name, such as storage.objects.read.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const capability = Schema.String.check(
  Schema.isPattern(/^[a-z][a-z0-9_-]*(?:\.[a-z][a-z0-9_-]*)+$/),
  Schema.isMaxLength(128)
)

/**
 * A decoded capability name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Capability = typeof capability.Type

/**
 * Reasons are safe for feature controls and do not include provider credentials.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Availability = Schema.Union([
  Schema.TaggedStruct("Available", {}),
  Schema.TaggedStruct("Disabled", {}),
  Schema.TaggedStruct("NotConfigured", {}),
  Schema.TaggedStruct("Denied", {}),
  Schema.TaggedStruct("Expired", {}),
  Schema.TaggedStruct("QuotaExceeded", {}),
  Schema.TaggedStruct("Unavailable", {})
])

/**
 * Current state of a declared capability.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Availability = typeof Availability.Type

/**
 * Resolve the latest availability for the active installation, app and actor.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Discovery extends Context.Service<Discovery, {
  readonly lookup: (name: Capability, resource?: string) => Effect.Effect<Availability>
}>()("@envoyos/sdk/Discovery") {}

/**
 * The capability an installed operation needs. Listing is a read, so `storage.objects.list` needs
 * `storage.objects.read`. A handoff lets a file leave the app, so it needs `storage.objects.share`, and adopting one
 * stores a file, so it needs `storage.objects.write`. An app that may notify the owner may read the owner's
 * preferences, so `notifications.preferences` needs `notifications.send`. Reading the events of other applications
 * is part of subscribing to them, so `events.read` needs `events.subscribe`. Every other operation is its own
 * capability. Sessions, background calls and job workers all authorize through this one table.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const requiredCapability = (operation: string): string => {
  switch (operation) {
    case "storage.objects.list":
      return "storage.objects.read"
    case "storage.objects.handoff":
      return "storage.objects.share"
    case "storage.objects.adopt":
      return "storage.objects.write"
    case "notifications.preferences":
      return "notifications.send"
    case "events.read":
      return "events.subscribe"
    default:
      return operation
  }
}

/**
 * The operations a job may call through its lease. A job declares the capability each one needs, as
 * {@link requiredCapability} names it, and the installation must hold it.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const jobOperations = [
  "jobs.run",
  "apps.call",
  "notifications.send",
  "notifications.preferences",
  "events.publish",
  "events.read",
  "telegram.commands",
  "intelligence.use",
  "search.index",
  "search.query",
  "links.read",
  "references.resolve",
  "storage.objects.read",
  "storage.objects.list",
  "storage.objects.handoff",
  "storage.objects.adopt",
  "storage.objects.write",
  "storage.objects.reserve",
  "storage.objects.publish",
  "storage.objects.delete"
] as const

/**
 * One of {@link jobOperations}.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const JobOperation = Schema.Literals(jobOperations)

/**
 * A decoded {@link JobOperation}.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type JobOperation = typeof JobOperation.Type
