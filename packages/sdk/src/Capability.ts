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
