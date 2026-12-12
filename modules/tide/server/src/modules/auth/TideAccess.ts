/**
 * Browser identity supplied by the host, independent of the extension bearer flow.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Actor } from "@envoyos/identity/Contract"
import type { Unauthenticated } from "@envoyos/tide-domain/Errors"
import { Context, type Effect } from "effect"
import type { HttpServerRequest } from "effect/http"

/**
 * Resolves an owner on the current Tide browser request.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TideAccess extends Context.Service<TideAccess, {
  readonly owner: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Actor, Unauthenticated>
}>()("@envoyos/tide-server/TideAccess") {}
