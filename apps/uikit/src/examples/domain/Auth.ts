/**
 * Who is calling. A browser signs in with a passkey and holds a session cookie; every other caller (the extension, an
 * agent over MCP, a phone) sends a device token. Both are the same user to the API: one middleware accepts either and
 * gives handlers the user with the scopes they hold.
 *
 * @since 0.0.1
 */
import * as Context from "effect/Context"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSecurity from "effect/http-api/HttpApiSecurity"
import * as Schema from "effect/Schema"
import { Unauthenticated } from "./Errors.ts"
import type { DeviceId, PasskeyId, SessionId, UserId } from "./Ids.ts"

/**
 * The session cookie: an opaque random token, httpOnly, so page scripts never see it.
 *
 * @stability unstable
 * @category security
 * @since 0.0.1
 */
export const sessionCookie = HttpApiSecurity.apiKey({ key: "tide_session", in: "cookie" })

/**
 * A device token, sent as `Authorization: Bearer <token>`. The server keeps only its hash.
 *
 * @stability unstable
 * @category security
 * @since 0.0.1
 */
export const deviceBearer = HttpApiSecurity.bearer

/**
 * What a caller may do: `read` captured data and suggestions, `write` suggestions, notes and plans, `ingest` captures
 * (the extension), `admin` (settings), and `ask` (Ask tide and Check with tide, which spend the models' budget).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Scope = Schema.Literals(["read", "write", "ingest", "admin", "ask"]).pipe(
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/Auth/Scope" })
)

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type Scope = typeof Scope.Type

/**
 * What a signed-in browser may do: everything but uploading captures, which only the extension's device token does.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const SESSION_SCOPES: ReadonlyArray<Scope> = ["read", "write", "admin", "ask"]

/**
 * What the extension is paired with: capturing what X loads (`ingest`), showing tide in X (`read`), and Ask and Check
 * (`ask`).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const EXTENSION_SCOPES: ReadonlyArray<Scope> = ["ingest", "read", "ask"]

/**
 * How a caller is signed in: a browser's session (and the passkey that opened it), or a device token.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SignedInVia =
  | { readonly _tag: "Session"; readonly session: SessionId; readonly passkey: PasskeyId }
  | { readonly _tag: "Device"; readonly device: DeviceId }

/**
 * The signed-in user, provided to handlers by {@link Authentication}, with the scopes the caller holds. Every service
 * call takes their id: no query runs without it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CurrentUser extends Context.Service<CurrentUser, {
  readonly id: UserId
  readonly scopes: ReadonlyArray<Scope>
  readonly via: SignedInVia
}>()("@envoyos/uikit/examples/domain/Auth/CurrentUser") {}

/**
 * Requires a live session cookie or a live device token, in that order; fails with `Unauthenticated` (401)
 * otherwise. What a caller may do past that is the endpoint's to check (`Forbidden`).
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class Authentication extends HttpApiMiddleware.Service<Authentication, { provides: CurrentUser }>()(
  "@envoyos/uikit/examples/domain/Auth/Authentication",
  { security: { session: sessionCookie, device: deviceBearer }, error: Unauthenticated }
) {}
