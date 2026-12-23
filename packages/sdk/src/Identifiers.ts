/**
 * Names shared by release commands, product manifests and model assignments.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * Host names owned by the platform.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const reserved: ReadonlyArray<string> = [
  "home",
  "os",
  "auth",
  "share",
  "login",
  "callback",
  "authorize",
  "api",
  "console",
  "ui",
  "mcp",
  "health",
  "system",
  "docs",
  "core",
  "storage",
  "events",
  "search",
  "identity",
  "settings",
  "worker",
  "workflows",
  "integrations",
  "notifications",
  "webhooks",
  "intelligence",
  "public",
  "information-schema"
]

/**
 * A product owns one DNS label, API prefix and environment namespace.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const applicationId = Schema.String.check(
  Schema.isPattern(/^[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/),
  Schema.makeFilter((value) => !reserved.includes(value))
)

/**
 * A role must be assignable through the model gateway.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const modelName = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/))

/**
 * The name an application provides an operation under. MCP clients see it as `<slug>.<name>`, so it has no dot.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const operationName = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,47}$/))

/**
 * One version of one provided operation. Versions start at 1.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperationVersion = Schema.Struct({
  name: operationName,
  version: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))
})

/**
 * Safe public name shared by release defaults, owner overrides and operator locks.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const displayName = Schema.NonEmptyString.check(Schema.isMaxLength(128), Schema.isPattern(/\S/))

/**
 * A UUID of any version, as the platform generates for database rows and connected accounts.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Uuid = Schema.String.check(Schema.isUUID())

/**
 * Generate one UUID per logical mutation. Persist it with the request and reuse it on retry.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperationId = Uuid

/**
 * A dedupe, category, group or choice key chosen by the application. Reuse the same key on retry.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Key = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/))

/**
 * One installation of an application for one owner.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InstallationId = Uuid.pipe(Schema.brand("InstallationId"))

/**
 * A decoded `InstallationId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type InstallationId = typeof InstallationId.Type

/**
 * The owner, member or guest an action runs for.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PrincipalId = Uuid.pipe(Schema.brand("PrincipalId"))

/**
 * A decoded `PrincipalId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PrincipalId = typeof PrincipalId.Type

/**
 * The installation's single owner. An owner is also a principal, so an `OwnerId` is a `PrincipalId`, but not the
 * other way round.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OwnerId = PrincipalId.pipe(Schema.brand("OwnerId"))

/**
 * A decoded `OwnerId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OwnerId = typeof OwnerId.Type

/**
 * A guest the owner invited. Guests get a random UUID when they enrol a passkey. A `GuestId` is a `PrincipalId`, but
 * not the other way round.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GuestId = PrincipalId.pipe(Schema.brand("GuestId"))

/**
 * A decoded `GuestId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GuestId = typeof GuestId.Type

/**
 * One durable job run. It stays fixed across retries.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RunId = Uuid.pipe(Schema.brand("RunId"))

/**
 * A decoded `RunId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RunId = typeof RunId.Type

/**
 * One owner-approved account binding.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BindingId = Uuid.pipe(Schema.brand("BindingId"))

/**
 * A decoded `BindingId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BindingId = typeof BindingId.Type

/**
 * One operation receipt recorded by the platform.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ReceiptId = Uuid.pipe(Schema.brand("ReceiptId"))

/**
 * A decoded `ReceiptId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ReceiptId = typeof ReceiptId.Type

/**
 * One immutable stored object version.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ObjectId = Uuid.pipe(Schema.brand("ObjectId"))

/**
 * A decoded `ObjectId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ObjectId = typeof ObjectId.Type

/**
 * One owner share grant.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShareId = Uuid.pipe(Schema.brand("ShareId"))

/**
 * A decoded `ShareId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ShareId = typeof ShareId.Type

/**
 * One signed-in browser or device.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeviceId = Uuid.pipe(Schema.brand("DeviceId"))

/**
 * A decoded `DeviceId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DeviceId = typeof DeviceId.Type

/**
 * One owner-approved agent definition.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentId = Uuid.pipe(Schema.brand("AgentId"))

/**
 * A decoded `AgentId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentId = typeof AgentId.Type

/**
 * One agent run.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentRunId = Uuid.pipe(Schema.brand("AgentRunId"))

/**
 * A decoded `AgentRunId`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentRunId = typeof AgentRunId.Type
