/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden } from "../Errors.ts"
import { ModelJob, SpendCheck } from "../models/Jobs.ts"

/**
 * Spent and cap, in micro-dollars.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SpendAgainstCap = Schema.Struct({ spentMicros: Schema.Int, capMicros: Schema.NullOr(Schema.Int) })

/**
 * Role readiness, personal switches and the gateway’s UTC application budgets. A null cap means no app-wide limit.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ModelsStatus extends Schema.Class<ModelsStatus>("@envoyos/tide-domain/api/ModelsApi/ModelsStatus")({
  on: Schema.Boolean,
  drafting: Schema.Boolean,
  classification: Schema.Boolean,
  paused: Schema.Boolean,
  draftModel: Schema.String,
  smallModel: Schema.String,
  day: SpendAgainstCap,
  month: SpendAgainstCap,
  jobs: Schema.Array(Schema.Struct({ job: ModelJob, on: Schema.Boolean, check: SpendCheck }))
}) {}

/**
 * One UTC day's spend on one role and model.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const SpendRow = Schema.Struct({
  day: Schema.String,
  role: Schema.String,
  model: Schema.String,
  calls: Schema.Int,
  costMicros: Schema.Int
}).annotate({ identifier: "@envoyos/tide-domain/api/ModelsApi/SpendRow" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SpendRow = typeof SpendRow.Type

/**
 * The server's models for Settings → AI and Home's meter: their status and caps, and spend by day and role (the last
 * `days`, 30 by default, newest first). Signed-in sessions only.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class ModelsApi extends HttpApiGroup.make("models").add(
  HttpApiEndpoint.get("status", "/models/status", { success: ModelsStatus, error: Forbidden }),
  HttpApiEndpoint.get("spend", "/models/spend", {
    query: {
      days: Schema.optionalKey(
        Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: 90 }))
      )
    },
    success: Schema.Array(SpendRow),
    error: Forbidden
  })
).middleware(Authentication) {}
