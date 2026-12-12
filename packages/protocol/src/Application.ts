/**
 * Browser-safe application descriptors.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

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
