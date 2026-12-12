/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Day } from "../brief/Brief.ts"
import { Forbidden, NotFound } from "../Errors.ts"
import { WeekPlan } from "../plan/Plan.ts"
import { AccountQuery } from "../Queries.ts"
import { SuggestionKind } from "../suggestions/Kinds.ts"

/**
 * An account's week: scheduled and posted posts day by day from `start` (a day; this week's Monday by default), the
 * posting limits broken, and the days with no post; and the next good hours to post a kind (`count`, 3 by default).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class PlanApi extends HttpApiGroup.make("plan").add(
  HttpApiEndpoint.get("week", "/plan/week", {
    query: { ...AccountQuery, start: Schema.optionalKey(Day) },
    success: WeekPlan,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("timing", "/plan/timing", {
    query: {
      ...AccountQuery,
      kind: SuggestionKind,
      count: Schema.optionalKey(
        Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: 10 }))
      )
    },
    success: Schema.Array(Schema.Struct({ at: Schema.DateTimeUtc, activity: Schema.Number })),
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}
