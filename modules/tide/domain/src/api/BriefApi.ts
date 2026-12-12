/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { BriefFacts, Day } from "../brief/Brief.ts"
import { Forbidden, NotFound } from "../Errors.ts"
import { AccountQuery } from "../Queries.ts"

/**
 * The morning brief's facts for an account's day (`day`, today in the user's time zone by default).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class BriefApi extends HttpApiGroup.make("brief").add(
  HttpApiEndpoint.get("get", "/brief", {
    query: { ...AccountQuery, day: Schema.optionalKey(Day) },
    success: BriefFacts,
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}
