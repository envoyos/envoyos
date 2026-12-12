/**
 * Browser-safe application descriptors.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

import products from "./products.json" with { type: "json" }

/**
 * Host names owned by the platform.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const reserved = [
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

const destination = Schema.String.check(
  Schema.isPattern(/^\/[a-zA-Z0-9_/-]*$/),
  Schema.makeFilter((path) => !path.startsWith("//"))
)
const action = {
  id: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  permission: Schema.NonEmptyString,
  destination
}
const widget = Schema.Struct({
  ...action,
  version: Schema.Int.check(Schema.isGreaterThan(0)),
  refreshSeconds: Schema.Int.check(Schema.isBetween({ minimum: 30, maximum: 86400 }))
})

/**
 * Render text fields only. Resolve destinations against the registered app host.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WidgetResult = Schema.Struct({
  version: Schema.Int,
  fields: Schema.Array(Schema.Struct({ label: Schema.NonEmptyString, value: Schema.String }))
})

/**
 * The ID owns one API prefix. Proxy routing is an explicit opt-in.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Application = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,61}[a-z0-9]$|^[a-z]$/)),
  name: Schema.NonEmptyString,
  host: Schema.String,
  proxy: Schema.Boolean,
  icon: Schema.optionalKey(Schema.NonEmptyString),
  catalog: Schema.optionalKey(destination),
  capabilities: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  actions: Schema.optionalKey(Schema.Array(Schema.Struct(action))),
  widgets: Schema.optionalKey(Schema.Array(widget)),
  jobs: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  integrations: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  commands: Schema.Array(Schema.NonEmptyString)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Application = typeof Application.Type

/**
 * Test products shared by the local edge, server and release rehearsal.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const fixtureApplications = (domain: string): ReadonlyArray<Application> => [
  { id: "alpha", name: "Alpha", host: "alpha." + domain, proxy: false, commands: [] },
  { id: "beta", name: "Beta", host: "beta." + domain, proxy: true, commands: [] }
]

/**
 * Resolve checked-in product descriptors for an installation.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const registeredApplications = (domain: string) =>
  Schema.decodeUnknownSync(Schema.Array(Application))(
    (products as ReadonlyArray<{ id: string }>).map((product) => ({
      ...product,
      host: product.id + "." + domain,
      proxy: false
    }))
  )
