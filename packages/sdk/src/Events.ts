/**
 * Versioned application events. The issuer assigns the source installation.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { Uuid } from "./Identifiers.ts"
import { RecordId, resourceName } from "./Resource.ts"

const name = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,47}$/))
const topic = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/), Schema.isMaxLength(96))
const version = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))

/**
 * Only explicitly declared string attributes can accompany a resource reference.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Topics = Schema.Array(Schema.Struct({
  name: topic,
  version,
  resource: resourceName,
  fields: Schema.Array(name).check(Schema.isMaxLength(24))
})).check(Schema.isMaxLength(64))

/**
 * Persist a stable UUID alongside the source change and retain it across retries.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Publication = Schema.Struct({
  key: Uuid,
  name: topic,
  version,
  id: RecordId,
  revision: Schema.Int.check(Schema.isGreaterThan(0)),
  fields: Schema.Record(name, Schema.String.check(Schema.isMaxLength(1024)))
})

/**
 * The capability that authorizes an installed events operation. Reading the events of other applications is part of
 * subscribing to them, so `events.read` needs `events.subscribe`. Every other operation is its own capability.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const capabilityOf = (operation: string) => operation === "events.read" ? "events.subscribe" : operation
