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
export const SpendAgainstCap = Schema.Struct({ spentMicros: Schema.Int, capMicros: Schema.Int })

/**
 * The server's models for the user now: on (a key, and the user's switch), the model ids, the day's and month's spend
 * against their caps (the month's bounded by the server's), and whether each job may run.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ModelsStatus
  extends Schema.Class<ModelsStatus>("@envoyos/uikit/examples/domain/api/ModelsApi/ModelsStatus")({
    on: Schema.Boolean,
    keyPresent: Schema.Boolean,
    draftModel: Schema.String,
    smallModel: Schema.String,
    day: SpendAgainstCap,
    month: Schema.Struct({ ...SpendAgainstCap.fields, serverCapMicros: Schema.Int }),
    jobs: Schema.Array(Schema.Struct({ job: ModelJob, on: Schema.Boolean, check: SpendCheck }))
  })
{}

/**
 * One UTC day's spend on one job and model.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const SpendRow = Schema.Struct({
  day: Schema.String,
  job: ModelJob,
  model: Schema.String,
  calls: Schema.Int,
  costMicros: Schema.Int
}).annotate({ identifier: "@envoyos/uikit/examples/domain/api/ModelsApi/SpendRow" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SpendRow = typeof SpendRow.Type

/**
 * The server's models for Settings → AI and Home's meter: their status and caps, and spend by day and job (the last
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
