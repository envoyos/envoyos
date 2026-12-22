/**
 * The share host's transport. Requests go to the same origin, skip the HTTP cache, refuse redirects and give up after
 * the installation's request timeout.
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "@envoyos/react-host/IdentityMark"
import { Effect } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom } from "effect/reactivity"

/**
 * The runtime every share atom runs in.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const shareRuntime = Atom.runtime(FetchHttpClient.layer)

/**
 * Where share endpoints are sent. The share session travels in `x-share`, never in a body that a log could keep.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const withSession = (session?: string) => ({
  baseUrl: location.origin,
  transformClient: (client: HttpClient.HttpClient) =>
    session ? HttpClient.mapRequest(client, HttpClientRequest.setHeader("x-share", session)) : client
})

/**
 * Apply the share request policy to one request.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const exchange = <A, E, R>(request: Effect.Effect<A, E, R>) =>
  request.pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { cache: "no-store", redirect: "error" }),
    Effect.timeout(identity?.defaults?.shareRequestTimeoutMs ?? 15000)
  )
