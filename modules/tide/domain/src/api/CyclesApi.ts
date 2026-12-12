/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Cycle } from "../cycles/Cycle.ts"
import { Forbidden } from "../Errors.ts"

/**
 * The agent's latest cycles, newest first (20 unless `limit` says otherwise, at most 50): a browser's session or a
 * device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class CyclesApi extends HttpApiGroup.make("cycles").add(
  HttpApiEndpoint.get("list", "/cycles", {
    query: {
      limit: Schema.optionalKey(
        Schema.NumberFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: 50 }))
      )
    },
    success: Schema.Array(Cycle),
    error: Forbidden
  })
).middleware(Authentication) {}
