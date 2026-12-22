/**
 * The share host's transport. Requests go to the same origin, skip the HTTP cache, refuse redirects and give up after
 * the installation's request timeout.
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "@envoyos/react-host/IdentityMark"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom } from "effect/reactivity"

/**
 * The HTTP client share requests go through. Live it is `fetch`, recording each request for browser telemetry. A
 * preview sets `Endpoint.layerFetch` with its in-page fetch on its own registry, so a preview never reaches the API.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const shareTransportAtom = Atom.make<Layer.Layer<HttpClient.HttpClient>>(
  Layer.effect(HttpClient.HttpClient, Effect.map(HttpClient.HttpClient, Requests.observe(Requests.page))).pipe(
    Layer.provide(FetchHttpClient.layer)
  )
).pipe(
  Atom.keepAlive
)

/**
 * The runtime every share atom runs in.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const shareRuntime = Atom.runtime((get) => get(shareTransportAtom))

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
