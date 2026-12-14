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

const product = Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,61}[a-z0-9]$|^[a-z]$/)),
  name: Schema.NonEmptyString,
  icon: Schema.optionalKey(Schema.NonEmptyString),
  catalog: Schema.optionalKey(destination),
  server: Schema.optionalKey(Schema.Boolean),
  events: Schema.optionalKey(Schema.Array(Schema.Struct({
    name: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]*(?:[.][a-z][a-z0-9_-]*)+$/)),
    resource: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]*$/)),
    version: Schema.Int.check(Schema.isGreaterThan(0)),
    search: Schema.Boolean
  }))),
  modelRoles: Schema.optionalKey(
    Schema.Array(Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_][a-zA-Z0-9_.:-]{0,127}$/)))
  ),
  capabilities: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  actions: Schema.optionalKey(Schema.Array(Schema.Struct(action))),
  widgets: Schema.optionalKey(Schema.Array(widget)),
  jobs: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  integrations: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  commands: Schema.Array(Schema.NonEmptyString)
})

/**
 * Product metadata is independent of the installation domain.
 *
 * @stability experimental
 * @category models
 * @since 0.0.1
 */
export const registeredProducts = Schema.decodeUnknownSync(Schema.Array(product))(products)

/**
 * The ID owns one API prefix. Proxy routing is an explicit opt-in.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Application = Schema.Struct({
  ...product.fields,
  host: Schema.String,
  proxy: Schema.Boolean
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
export const registeredApplications = (domain: string): ReadonlyArray<Application> =>
  registeredProducts.map((entry) => ({ ...entry, host: entry.id + "." + domain, proxy: false }))
