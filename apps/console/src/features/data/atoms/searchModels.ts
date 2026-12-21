/**
 * Search embedding models: their build progress, adding the assigned model and switching to it.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { privacy } from "@envoyos/protocol/ai/Profiles"
import { Effect, Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

type Models = ReadonlyArray<typeof SearchModel.Type>

/**
 * The model reads and writes of the search screen. Preview supplies its own simulation with the same shape.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SearchModelSource {
  readonly models: Atom.Atom<AsyncResult.AsyncResult<Models, unknown>>
  readonly add: Atom.AtomResultFn<typeof privacy.Type, Models, unknown>
  readonly activate: Atom.AtomResultFn<string, Models, unknown>
}

/**
 * Poll every 2 seconds while a model has queued documents, so the screen follows a build until every document has
 * a vector or has failed. Live and preview sources both use it.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const followBuild = refreshWhileVisible<Models, unknown>((result) =>
  Option.getOrElse(AsyncResult.value(result), () => [])
      .some((model) => model.state === "building" && model.pending > 0)
    ? "2 seconds"
    : undefined
)

const models = EnvoyosApiClient.query("workspaceMaintenance", "models", { reactivityKeys: queryKeys.search.list })
  .pipe(followBuild)

/**
 * Read the models, start building the model assigned to "Search embeddings", and switch search to a built model.
 * Adding needs a fresh sign-in and fails `Conflict` while another model builds. Activating fails `Conflict` while
 * documents remain queued. Only search reads refresh.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const searchModels: SearchModelSource = {
  models,
  add: EnvoyosApiClient.runtime.fn<typeof privacy.Type>()(
    Effect.fnUntraced(function*(privacy) {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.addModel({ payload: { privacy } }).pipe(
        endpointWrite(queryKeys.search.invalidate)
      )
    })
  ).pipe(Atom.setIdleTTL(0)),
  activate: EnvoyosApiClient.runtime.fn<string>()(
    Effect.fnUntraced(function*(key) {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.activateModel({ payload: { key } }).pipe(
        endpointWrite(queryKeys.search.invalidate)
      )
    })
  ).pipe(Atom.setIdleTTL(0))
}
