/**
 * The browser session rules that the session middleware reads. The identity and storage modules own them and
 * provide this service, so the platform layer never imports a module.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Actor, RequestServices } from "@envoyos/identity/Contract"
import type { Unauthorized } from "@envoyos/sdk/Errors"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Context, type Effect } from "effect"
import type { HttpServerRequest } from "effect/http"

/**
 * Checks a browser session for the session middleware. `verify` resolves the session cookie of `app` in the current
 * transaction and checks the CSRF proof of a POST. `grantCookie` names the cookie that carries a redeemed share.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class BrowserSession extends Context.Service<BrowserSession, {
  readonly verify: (
    request: HttpServerRequest.HttpServerRequest,
    app: string
  ) => Effect.Effect<
    { readonly actor: Actor; readonly csrf: string },
    Unauthorized | EffectDrizzleQueryError,
    RequestServices
  >
  readonly grantCookie: string
}>()("@envoyos/server/platform/http/BrowserSession") {}
