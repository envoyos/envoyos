/**
 * Owner actions and non-secret recovery point metadata.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const uuid = Schema.String.check(Schema.isUUID())
const target = { id: uuid, slug: applicationId, revision: Schema.Int }

/** @internal */
export const PointRequest = Schema.Union([
  Schema.Struct({ ...target, action: Schema.Literal("snapshot") }),
  Schema.Struct({ ...target, action: Schema.Literal("restore"), point: uuid, confirm: applicationId })
])

/** @internal */
export const Point = Schema.Struct({
  id: uuid,
  slug: applicationId,
  point: uuid,
  version: Schema.NonEmptyString,
  at: Schema.Int,
  reason: Schema.Literals(["manual", "update", "safety"]),
  bytes: Schema.Int
})

/** @internal */
export const Points = Schema.Array(Point)
