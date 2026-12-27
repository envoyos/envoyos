/**
 * Where browser requests to the central API go, and the transport that sends them. It holds no API definition, so a
 * screen that calls a few endpoints through `@envoyos/client/Endpoint` does not load the typed operator client.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom, type AtomRegistry } from "effect/reactivity"

import { authenticated, credentials } from "./Client.ts"
import { confirming } from "./Confirmation.ts"
import { layerFetch } from "./Endpoint.ts"

/**
 * Where the operator client sends requests. `Live` reaches the central API at `origin`. `onUnauthorized` runs once for
 * each 401 response, before the typed failure reaches the caller; Console passes the grant's revoke, and without it a
 * 401 stays an ordinary typed failure. `observe` wraps the transport, for example to time requests for browser
 * telemetry.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LiveConnection {
  readonly _tag: "Live"
  readonly origin: string
  readonly csrf?: string
  readonly onUnauthorized?: () => void
  readonly observe?: (client: HttpClient.HttpClient) => HttpClient.HttpClient
}

/**
 * A connection served inside the page. Requests go to `fetch` under `previewOrigin` and never reach the network or
 * `globalThis.fetch`. `onUnauthorized` behaves as on a live connection, so a simulated signed-out session ends the
 * preview session the same way.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewConnection {
  readonly _tag: "Preview"
  readonly fetch: typeof globalThis.fetch
  readonly onUnauthorized?: () => void
}

/**
 * A live or preview connection.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ApiConnection = LiveConnection | PreviewConnection

/**
 * The origin preview requests carry. It is reserved (RFC 2606), so a request that escaped the preview fetch could not
 * resolve.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const previewOrigin = "http://preview.invalid"

/**
 * The origin a connection's requests carry, for code that builds URLs beside the typed client, such as the live
 * stream.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const connectionOrigin = (connection: ApiConnection) =>
  connection._tag === "Live" ? connection.origin : previewOrigin

/**
 * Set once on the browser registry before mounting any protected queries.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const apiConnectionAtom = Atom.make<ApiConnection | null>(null).pipe(Atom.keepAlive)

/**
 * A protected query ran before `apiConnectionAtom` was set. The client layer cannot fail, so this reaches the caller
 * as a defect. Set the connection before mounting any protected query.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ApiConnectionError extends Schema.TaggedError<ApiConnectionError>(
  "@envoyos/client/Connection/ApiConnectionError"
)("ApiConnectionError", { reason: Schema.Literal("Missing") }) {}

/**
 * The transport for a connection. Requests carry the connection's origin and credentials, and a 401 runs its
 * `onUnauthorized` first. A refusal that needs a recent sign-in asks the owner through `registry` and sends the
 * request again. Without a connection every request dies with `ApiConnectionError`.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = (
  connection: ApiConnection | null,
  registry: AtomRegistry.AtomRegistry
): Layer.Layer<HttpClient.HttpClient> => {
  if (!connection) {
    return Layer.effect(HttpClient.HttpClient, Effect.die(new ApiConnectionError({ reason: "Missing" })))
  }

  const { onUnauthorized } = connection
  const signOut = (client: HttpClient.HttpClient) =>
    HttpClient.tap(
      client,
      (response) => response.status === 401 && onUnauthorized ? Effect.sync(onUnauthorized) : Effect.void
    )

  if (connection._tag === "Preview") {
    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(
        HttpClient.HttpClient,
        (client) =>
          confirming(registry)(signOut(HttpClient.mapRequest(client, HttpClientRequest.prependUrl(previewOrigin))))
      )
    ).pipe(Layer.provide(layerFetch(connection.fetch)))
  }

  const authenticate = connection.csrf ? authenticated(connection.csrf) : credentials
  const { observe = (client: HttpClient.HttpClient) => client } = connection

  return Layer.effect(
    HttpClient.HttpClient,
    Effect.map(HttpClient.HttpClient, (client) =>
      confirming(registry)(observe(
        signOut(authenticate(client).pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(connection.origin))))
      )))
  ).pipe(Layer.provide(FetchHttpClient.layer))
}

/**
 * The transport for the registry's `apiConnectionAtom`, for endpoint callers that run beside the typed client.
 * @stability unstable
 * @category runtimes
 * @since 0.0.1
 */
export const runtime = Atom.runtime((get) => layer(get(apiConnectionAtom), get.registry))
