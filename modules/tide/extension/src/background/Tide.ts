// tide's API as the extension calls it: the shared `TideApi` contract, so the server and the extension never disagree
// on a route or a payload, at the connection's server, with its device token (none while pairing).
import { TideApi } from "@envoyos/tide-domain/Api"
import { ContractVersion, contractVersionHeader } from "@envoyos/tide-domain/Contract"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Layer from "effect/Layer"

/** Where tide is and the device token to call it with. */
export interface Connection {
  readonly serverUrl: string
  readonly token: string
}

const makeClient = (serverUrl: string, token: string | null) =>
  HttpApiClient.make(TideApi, {
    baseUrl: serverUrl,
    transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders({
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
      [contractVersionHeader]: String(ContractVersion)
    }))
  })

/** A typed client of tide's API. */
export type TideClient = Effect.Success<ReturnType<typeof makeClient>>

/** Makes typed clients of tide's API, one per connection. */
export class Tide extends Context.Service<Tide, {
  readonly client: (connection: Connection) => Effect.Effect<TideClient>
  /** A client with no token, for redeeming a pairing code. */
  readonly anonymous: (serverUrl: string) => Effect.Effect<TideClient>
}>()("@envoyos/tide-extension/Tide") {
  static readonly layer = Layer.effect(
    Tide,
    Effect.gen(function*() {
      // Chromium can send site cookies to hosts granted to an extension, even with same-origin credentials.
      const http = HttpClient.transformResponse(
        yield* HttpClient.HttpClient,
        (response) => Effect.provideService(response, FetchHttpClient.RequestInit, { credentials: "omit" })
      )

      return Tide.of({
        client: (connection) =>
          makeClient(connection.serverUrl, connection.token).pipe(Effect.provideService(HttpClient.HttpClient, http)),
        anonymous: (serverUrl) => makeClient(serverUrl, null).pipe(Effect.provideService(HttpClient.HttpClient, http))
      })
    })
  )
}
