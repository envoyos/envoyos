import { apiConnectionAtom } from "@envoyos/client/Atoms"
import { authenticated, credentials } from "@envoyos/client/Client"
import { TideApi } from "@envoyos/tide-domain/Api"
import { ContractVersion, contractVersionHeader } from "@envoyos/tide-domain/Contract"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as AtomHttpApi from "effect/reactivity/AtomHttpApi"
import * as Reactivity from "effect/reactivity/Reactivity"

/** The signed-in user refetches when this key is invalidated: signing in, and any request answered 401. */
export const sessionReactivityKey = "session"

/** Queries tagged with this key refetch after the live stream reconnects, so missed events never leave stale data. */
export const liveReactivityKey = "live"

export const devicesReactivityKey = "devices"

/** The accounts and their overviews (followers, last capture). */
export const accountsReactivityKey = "accounts"

/** The user's settings. */
export const settingsReactivityKey = "settings"

/** Suggestions, in any list or detail. */
export const suggestionsReactivityKey = "suggestions"

/** Week plans: scheduled and posted posts. */
export const planReactivityKey = "plan"

/** Memory: its entries and their history. */
export const memoryReactivityKey = "memory"

/** The agent's cycles. */
export const cyclesReactivityKey = "cycles"

/** The server's models: their status and spend, which every Ask turn adds to. */
export const modelsReactivityKey = "models"

/** Who waits for an answer, and their stats: People's waiting list and Home's slot. */
export const peopleReactivityKey = "people"

export class TideApiClient extends AtomHttpApi.Service<TideApiClient>()("@envoyos/tide-web/TideApiClient", {
  api: TideApi,
  httpClient: (get) => {
    const connection = get(apiConnectionAtom)
    if (!connection) return Layer.effect(HttpClient.HttpClient, Effect.die("Missing Tide API connection"))

    const authenticate = connection.csrf ? authenticated(connection.csrf) : credentials
    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(
        HttpClient.HttpClient,
        (client) => authenticate(client).pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(connection.origin)))
      )
    ).pipe(Layer.provide(FetchHttpClient.layer))
  },
  transformClient: flow(
    HttpClient.mapRequest(HttpClientRequest.setHeader(contractVersionHeader, String(ContractVersion))),
    HttpClient.tap((response) =>
      Effect.gen(function*() {
        if (response.status !== 401 || new URL(response.request.url).pathname === "/tide/auth/session") return

        const reactivity = yield* Effect.serviceOption(Reactivity.Reactivity)
        if (Option.isSome(reactivity)) reactivity.value.invalidateUnsafe([sessionReactivityKey])
      })
    )
  )
}) {}
