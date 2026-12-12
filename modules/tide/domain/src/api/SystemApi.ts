/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"

/**
 * What the server runs: its release, its contract version and its clock.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class ServerVersion extends Schema.Class<ServerVersion>("@envoyos/tide-domain/api/SystemApi/ServerVersion")({
  version: Schema.String,
  contract: Schema.Int,
  serverTime: Schema.DateTimeUtc
}) {}

/**
 * `GET /tide/version`. Health checks (`/health`) stay outside the contract, for the load balancer and Docker.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class SystemApi extends HttpApiGroup.make("system").add(
  HttpApiEndpoint.get("version", "/version", { success: ServerVersion })
) {}
