/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { Authentication } from "../Auth.ts"
import { Forbidden } from "../Errors.ts"
import { LiveEvent } from "../events/LiveEvent.ts"

/**
 * `GET /tide/events`: the signed-in browser's live events, as Server-Sent Events (one JSON `LiveEvent` per message),
 * with a `Heartbeat` every 25 seconds. A browser's session only (`Forbidden { sessionRequired }` for a device).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class EventsApi extends HttpApiGroup.make("events").add(
  HttpApiEndpoint.get("watch", "/events", {
    success: HttpApiSchema.StreamSse({ data: LiveEvent }),
    error: Forbidden
  })
).middleware(Authentication) {}
