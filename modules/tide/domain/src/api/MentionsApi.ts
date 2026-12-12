/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden, InvalidRequest, NotFound } from "../Errors.ts"
import { Mention, Notification } from "../mentions/Mention.ts"
import { Page, PageQuery } from "../Page.ts"
import { AccountQuery, SinceQuery } from "../Queries.ts"

/**
 * What waits for one of the user's accounts, newest first: replies, mentions and quotes (only those it hasn't
 * answered with `unanswered=true`), and X's notifications. A session or a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class MentionsApi extends HttpApiGroup.make("mentions").add(
  HttpApiEndpoint.get("mentions", "/mentions", {
    query: {
      ...AccountQuery,
      ...SinceQuery,
      ...PageQuery,
      unanswered: Schema.optionalKey(Schema.Literals(["true", "false"]))
    },
    success: Page(Mention),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("notifications", "/mentions/notifications", {
    query: { ...AccountQuery, ...SinceQuery, ...PageQuery },
    success: Page(Notification),
    error: [Forbidden, NotFound, InvalidRequest]
  })
).middleware(Authentication) {}
