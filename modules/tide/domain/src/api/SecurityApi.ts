/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import { AuditEvent } from "../audit/AuditEvent.ts"
import { Authentication } from "../Auth.ts"
import { Forbidden } from "../Errors.ts"
import { Page, PageQuery } from "../Page.ts"

/**
 * The user's security log, newest first: a browser's session or a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class SecurityApi extends HttpApiGroup.make("security").add(
  HttpApiEndpoint.get("events", "/security/events", { query: PageQuery, success: Page(AuditEvent), error: Forbidden })
).middleware(Authentication) {}
