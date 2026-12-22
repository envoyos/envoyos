/**
 * The generated `web/src/lib/api.ts`: the typed client every feature atom reads through.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const api = `import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { Atom, AtomHttpApi } from "effect/reactivity"

import { Api } from "../../../shared/Api.ts"

// Set once on each registry before any query mounts. A new workspace or session opens a new registry.
export const apiConnectionAtom = Atom.make<{ readonly workspace: string | null; readonly csrf?: string } | null>(null)
  .pipe(Atom.keepAlive)

export class NotesApiClient extends AtomHttpApi.Service<NotesApiClient>()("NotesApiClient", {
  api: Api,
  httpClient: (get) => {
    const connection = get(apiConnectionAtom)
    if (!connection) return Layer.effect(HttpClient.HttpClient, Effect.die("Set the API connection first."))

    const { workspace, csrf } = connection

    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(HttpClient.HttpClient, (client) =>
        client.pipe(
          HttpClient.mapRequest((request) => {
            const scoped = HttpClientRequest.prependUrl(request, location.origin)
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
