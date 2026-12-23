/**
 * Authentication middleware contracts. Every group carries one of them, so a new endpoint states who may call it.
 * The server implements each contract. Middleware errors join every endpoint's error list, so clients decode them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Actor } from "@envoyos/protocol/Identity"
import {
  Forbidden,
  FreshSignInRequired,
  PayloadTooLarge,
  RateLimited,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import { Context, type Redacted } from "effect"
import { HttpApiMiddleware, HttpApiSecurity } from "effect/http-api"

/**
 * The session cookie a group reads: an application ID, `system`, `share` or `family` (the Home cookie). Set it with
 * `group.annotate(Surface, app)`. A group without the annotation reads the `system` cookie. Session middleware adds
 * no OpenAPI security scheme, so each group that sets a surface also names the cookie in its `OpenApi.Description`.
 *
 * @stability unstable
 * @category annotations
 * @since 0.0.1
 */
export const Surface = Context.Reference<string>("@envoyos/api/Security/Surface", { defaultValue: () => "system" })

/**
 * Marks an endpoint, or every endpoint of a group, on the API host that Home calls from its own origin. The server
 * builds Home's CORS allowlist from these marks, so an endpoint Home starts calling must carry one. Set it with
 * `endpoint.annotate(HomeOrigin, true)` or `group.annotate(HomeOrigin, true)`. Console may call every `/system` route
 * and needs no mark.
 *
 * @stability unstable
 * @category annotations
 * @since 0.0.1
 */
export const HomeOrigin = Context.Reference<boolean>("@envoyos/api/Security/HomeOrigin", { defaultValue: () => false })

/**
 * The signed-in actor that `OwnerSession` or `MemberSession` resolved, with the CSRF proof of its session. The
 * session was read in its own transaction before the handler ran.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class SessionActor extends Context.Service<SessionActor, Actor & { readonly csrf: string }>()(
  "@envoyos/api/Security/SessionActor"
) {}

/**
 * The live share grant that `ShareGrant` resolved. `token` is the share session the caller presented, so a handler
 * can resolve the grant again inside its own transaction before it reads or writes.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CurrentGrant extends Context.Service<CurrentGrant, {
  readonly token: Redacted.Redacted<string>
  readonly id: string
  readonly app: string
  readonly resourceType: string
  readonly resourceId: string
  readonly version: string
  readonly live: boolean
  readonly actions: ReadonlyArray<string>
  readonly maxBytes: number
  readonly maxFiles: number
}>()("@envoyos/api/Security/CurrentGrant") {}

/**
 * The bearer token of a paired worker machine. The handler authenticates the device inside its own transaction,
 * which locks the device row for the update it makes.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CurrentMachine extends Context.Service<CurrentMachine, {
  readonly token: Redacted.Redacted<string>
}>()("@envoyos/api/Security/CurrentMachine") {}

/**
 * The bearer token of a paired terminal device. The handler authenticates the device inside its own transaction.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CurrentDevice extends Context.Service<CurrentDevice, {
  readonly token: Redacted.Redacted<string>
}>()("@envoyos/api/Security/CurrentDevice") {}

/**
 * Admits only the owner. Reads the session cookie of the group's {@link Surface} and, on POST, requires `Origin` and
 * the `x-csrf` proof. A missing, expired or revoked session, an `Authorization` header or a bad proof fails
 * `Unauthorized`. A signed-in guest fails `Forbidden` and stays signed in.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class OwnerSession extends HttpApiMiddleware.Service<OwnerSession, { provides: SessionActor }>()(
  "@envoyos/api/Security/OwnerSession",
  { error: [Unauthorized, Forbidden] }
) {}

/**
 * Admits the owner and guests that the group's {@link Surface} admits. It checks the session like
 * {@link OwnerSession}. A guest without a grant for the surface fails `Forbidden`. The `system` surface admits every
 * guest, because Home guests hold the system cookie, so its handlers decide what a guest may read. The `share`
 * surface admits every guest.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class MemberSession extends HttpApiMiddleware.Service<MemberSession, { provides: SessionActor }>()(
  "@envoyos/api/Security/MemberSession",
  { error: [Unauthorized, Forbidden] }
) {}

/**
 * Requires a recent verification from the actor that a session middleware provided. Add it to the endpoint, then
 * the session middleware to the group: the middleware added last runs first, so `SessionActor` exists when this
 * one reads it. A stale verification fails `FreshSignInRequired` before the handler runs.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class FreshSignIn extends HttpApiMiddleware.Service<FreshSignIn, { requires: SessionActor }>()(
  "@envoyos/api/Security/FreshSignIn",
  { error: FreshSignInRequired }
) {}

/**
 * Admits a redeemed share on the share host. The share session comes from the `x-share` header or the
 * `__Host-resource` cookie. A POST must come from the share origin. A missing, expired or revoked share fails
 * `Unauthorized`. A share that no longer admits the caller fails `Forbidden`. The handler checks the action.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class ShareGrant extends HttpApiMiddleware.Service<ShareGrant, { provides: CurrentGrant }>()(
  "@envoyos/api/Security/ShareGrant",
  { error: [Unauthorized, Forbidden] }
) {}

/**
 * Admits a worker machine by its bearer token. A browser request, with an `Origin` or a cookie, and a token that is
 * not 43 base64url characters fail `Unauthorized`.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class WorkerBearer extends HttpApiMiddleware.Service<WorkerBearer, { provides: CurrentMachine }>()(
  "@envoyos/api/Security/WorkerBearer",
  { error: Unauthorized, security: { bearer: HttpApiSecurity.bearer } }
) {}

/**
 * Admits a paired terminal device by its bearer token, with the same transport rules as {@link WorkerBearer}.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class DeviceBearer extends HttpApiMiddleware.Service<DeviceBearer, { provides: CurrentDevice }>()(
  "@envoyos/api/Security/DeviceBearer",
  { error: Unauthorized, security: { bearer: HttpApiSecurity.bearer } }
) {}

/**
 * Admits a signed inbound webhook before its body is read. A request with an `Origin`, a cookie or an
 * `Authorization` header fails `Forbidden`. A declared body over 64 KiB fails `PayloadTooLarge`. The handler
 * verifies the signature over the raw bytes.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class SignedRelay extends HttpApiMiddleware.Service<SignedRelay>()(
  "@envoyos/api/Security/SignedRelay",
  { error: [Forbidden, PayloadTooLarge] }
) {}

/**
 * Applies the identity host rules, together with a session or public middleware. It requires a same-origin
 * `Origin` (pairing and terminal calls send none), a JSON body, the right host for the operation and the
 * per-operation attempt limit. It marks every response `no-store` and records a deny audit row when the handler
 * refuses the caller. A refused request fails `Forbidden`, a spent limit `RateLimited` and an unreachable limit
 * store `Unavailable`.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class IdentityGate extends HttpApiMiddleware.Service<IdentityGate>()(
  "@envoyos/api/Security/IdentityGate",
  { error: [Forbidden, RateLimited, Unavailable] }
) {}

/**
 * Admits every caller. It does nothing, so that a public group states the choice explicitly.
 *
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export class Public extends HttpApiMiddleware.Service<Public>()("@envoyos/api/Security/Public") {}
