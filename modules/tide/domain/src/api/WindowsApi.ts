/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden, NotFound } from "../Errors.ts"
import { AccountId } from "../Ids.ts"
import { OpenWindow } from "../windows/Window.ts"

/**
 * Reply windows still open (pinged, their suggestion not yet posted, skipped or expired), the soonest to close first;
 * one account's, or every account's. A session or a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class WindowsApi extends HttpApiGroup.make("windows").add(
  HttpApiEndpoint.get("list", "/windows", {
    query: { account: Schema.optionalKey(AccountId) },
    success: Schema.Array(OpenWindow),
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}
