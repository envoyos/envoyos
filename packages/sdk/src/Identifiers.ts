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
export const reserved = [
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
 * Generate one UUID per logical mutation. Persist it with the request and reuse it on retry.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperationId = Schema.String.check(Schema.isUUID())

/**
 * A UUID of any version, as the platform generates for database rows and connected accounts.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Uuid = Schema.String.check(Schema.isUUID())
