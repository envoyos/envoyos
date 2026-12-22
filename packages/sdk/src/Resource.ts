/**
 * Portable identities for application-owned records. A reference alone grants no access.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { InstallationId } from "./Identifiers.ts"

/**
 * An immutable application revision. Treat local identifiers as opaque strings.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Reference = Schema.Struct({
  installation: InstallationId,
  kind: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)),
  id: Schema.NonEmptyString.check(
    Schema.isMaxLength(256),
    Schema.makeFilter((value) => Array.from(value).every((character) => character >= " "))
  ),
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  sensitivity: Schema.Literals(["private", "restricted", "public"])
})

/**
 * An installation-scoped pointer to one revision of a resource.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Reference = typeof Reference.Type
