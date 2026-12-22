/**
 * The generated `web/src/lib/api.ts`: the typed client every feature atom reads through.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `lib/api.ts`, the app's API client.
 * @internal
 */
export const api = `import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom, AtomHttpApi } from "effect/reactivity"

import { Api } from "../../../shared/Api.ts"

// Preview serves the API inside the page under this origin, so its requests never reach the network.
export const previewOrigin = "http://preview.invalid"

export interface ApiConnection {
  readonly workspace: string | null
  readonly csrf?: string
  // Set only by preview: the in-page server's fetch.
  readonly fetch?: typeof globalThis.fetch
}

// Set once on each registry before any query mounts. A new workspace or session opens a new registry.
export const apiConnectionAtom = Atom.make<ApiConnection | null>(null).pipe(Atom.keepAlive)

export class NotesApiClient extends AtomHttpApi.Service<NotesApiClient>()("NotesApiClient", {
  api: Api,
  httpClient: (get) => {
    const connection = get(apiConnectionAtom)
    if (!connection) return Layer.effect(HttpClient.HttpClient, Effect.die("Set the API connection first."))

    const { workspace, csrf, fetch } = connection
    // FetchHttpClient reads its fetch per request, so preview pins it on each response rather than on the layer.
    const served = (client: HttpClient.HttpClient) =>
      fetch
        ? HttpClient.transformResponse(
          client,
          (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
        )
        : client

    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(HttpClient.HttpClient, (client) =>
        served(client).pipe(
          HttpClient.mapRequest((request) => {
            const scoped = HttpClientRequest.prependUrl(request, fetch ? previewOrigin : location.origin)
            const listed = workspace === null ? scoped : HttpClientRequest.setUrlParam(scoped, "workspace", workspace)

            return csrf ? HttpClientRequest.setHeader(listed, "x-csrf", csrf) : listed
          }),
          // An ended session signs in again instead of showing a failure.
          HttpClient.tap((response) =>
            response.status === 401 ? Effect.sync(() => location.replace("/auth/login")) : Effect.void
          )
        ))
    ).pipe(Layer.provide(FetchHttpClient.layer))
  }
}) {}
`
