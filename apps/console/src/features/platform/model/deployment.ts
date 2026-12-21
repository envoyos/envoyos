/**
 * The releases the Deployments pages list.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * One release of the platform. The server reports only the running release, so `updated` and `status` come from
 * preview history alone.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Deployment = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  version: Schema.String,
  revision: Schema.String,
  ready: Schema.optional(Schema.Boolean),
  capabilities: Schema.optional(Schema.Array(Schema.String)),
  status: Schema.optional(Schema.String),
  updated: Schema.optional(Schema.Number)
})

/**
 * A decoded release.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Deployment = typeof Deployment.Type
