/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication, Scope } from "../Auth.ts"
import { User } from "../users/User.ts"

/**
 * Who is signed in, as the caller holds it: the user, the scopes, and whether through a browser's session or a device
 * token.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class SignedIn extends Schema.Class<SignedIn>("@envoyos/tide-domain/api/AuthApi/SignedIn")({
  user: User,
  scopes: Schema.Array(Scope),
  via: Schema.Literals(["session", "device"])
}) {}

/**
 * The authenticated Tide profile and its granted scopes.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class SessionApi extends HttpApiGroup.make("session").add(
  HttpApiEndpoint.get("current", "/auth/session", { success: SignedIn })
).middleware(Authentication) {}
