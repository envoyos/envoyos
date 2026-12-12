// Preview mode's mock API for one scenario, called through the API's typed client: every answer the mock gives is
// decoded with `TideApi`'s own schemas, as the web app decodes them.
import { TideApi } from "@envoyos/tide-domain/Api"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import { ACTIONS } from "../../src/preview/actions.ts"
import { mockApi } from "../../src/preview/server/MockApi.ts"
import { PreviewStore } from "../../src/preview/store.ts"
import type { ScenarioId } from "../../src/preview/world/cast.ts"

const clientOf = HttpApiClient.make(TideApi, { baseUrl: "http://preview.test" })

/** A scenario's preview store, and a typed client of its mock API. */
export class PreviewApi extends Context.Service<PreviewApi, {
  readonly store: PreviewStore
  readonly client: Effect.Success<typeof clientOf>
}>()("@envoyos/tide-web/test/PreviewApi") {
  // Each store starts from its scenario alone: what an earlier store saved in this process's session storage (its
  // actions and settings) would otherwise play again in it.
  static readonly layer = (scenario: ScenarioId) =>
    Layer.effect(
      PreviewApi,
      Effect.gen(function*() {
        sessionStorage.clear()
        const store = new PreviewStore(scenario, ACTIONS, Date.now(), "Europe/London")
        const api = yield* Effect.acquireRelease(
          Effect.sync(() => mockApi(store)),
          (api) => Effect.promise(() => api.dispose())
        )
        const fetch: typeof globalThis.fetch = (input, init) => api.handler(new Request(input, init))
        const client = yield* clientOf.pipe(
          Effect.provide(FetchHttpClient.layer),
          Effect.provideService(FetchHttpClient.Fetch, fetch)
        )
        return { store, client }
      })
    )
}
