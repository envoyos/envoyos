// Who sent a request, as the rate limits and idempotent replies key it: the session (a hash of its cookie, never the
// token itself), the device (a hash of its bearer token) and the client's address. The address is the
// `x-forwarded-for` entry the nearest trusted proxy wrote: `ENVOYOS_TIDE_TRUSTED_PROXY_HOPS` proxies append to the header (1 by
// default, Caddy, which writes the address it saw), so entries left of them are whatever the client claimed. 0 trusts
// no header and takes the socket's address.
import { type CurrentUser, sessionCookie } from "@envoyos/tide-domain/Auth"
import type { Unauthenticated } from "@envoyos/tide-domain/Errors"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { createHash } from "node:crypto"

/**
 * A request's caller: its session's and its device token's hashes, if it has them, and its address.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Caller {
  readonly session: string | null
  readonly device: string | null
  readonly address: string
}

/**
 * The client's address from `x-forwarded-for` (`forwardedFor`) behind `hops` trusted proxies, each of which appends
 * the address it saw: the entry `hops` from the right, or the leftmost when there are fewer. With no header, or no
 * trusted proxy, the socket's address (`remote`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const clientAddress = (forwardedFor: string | undefined, remote: string, hops: number): string => {
  if (hops <= 0 || forwardedFor === undefined) return remote
  const entries = forwardedFor.split(",").map((entry) => entry.trim()).filter((entry) => entry !== "")
  if (entries.length === 0) return remote
  return entries[Math.max(0, entries.length - hops)]!
}

const hashOf = (secret: string | undefined): string | null =>
  secret === undefined || secret === "" ? null : createHash("sha256").update(secret).digest("hex").slice(0, 32)

/**
 * Whether a session cookie's or a device token's secret names a live one. A port: the auth module answers it, so the
 * platform's middlewares key a caller by a session or device only once it is real.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class LiveCredentials extends Context.Service<LiveCredentials, {
  readonly resolve: (
    request: HttpServerRequest.HttpServerRequest
  ) => Effect.Effect<CurrentUser["Service"], Unauthenticated>
}>()("@envoyos/tide-server/LiveCredentials") {}

/**
 * The callers of requests: their address, and their session or device once it is known to be live.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Callers extends Context.Service<Callers, {
  /** The caller as the request says, unchecked: for keys a caller can only collide with themselves. */
  readonly claimed: (request: HttpServerRequest.HttpServerRequest) => Caller
  /** The caller, its session and device only when live: for limits a made-up cookie or token mustn't dodge. */
  readonly verified: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Caller>
}>()("@envoyos/tide-server/Callers") {
  static readonly layer = Layer.effect(
    Callers,
    Effect.gen(function*() {
      const hops = yield* Config.Int("ENVOYOS_TIDE_TRUSTED_PROXY_HOPS").pipe(Config.withDefault(1))
      const credentials = yield* LiveCredentials
      const secrets = (request: HttpServerRequest.HttpServerRequest) => {
        const authorization = request.headers["authorization"]
        return {
          session: request.cookies[sessionCookie.key],
          device: authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : undefined
        }
      }

      const claimed = (request: HttpServerRequest.HttpServerRequest): Caller => {
        const { device, session } = secrets(request)
        return {
          session: hashOf(session),
          device: hashOf(device),
          address: clientAddress(
            request.headers["x-forwarded-for"],
            Option.getOrElse(request.remoteAddress, () => "unknown"),
            hops
          )
        }
      }

      const verified = Effect.fnUntraced(function*(request: HttpServerRequest.HttpServerRequest) {
        const caller = claimed(request)
        const live = yield* credentials.resolve(request).pipe(Effect.isSuccess)
        return live ? caller : { session: null, device: null, address: caller.address }
      })

      return Callers.of({ claimed, verified })
    })
  )
}
