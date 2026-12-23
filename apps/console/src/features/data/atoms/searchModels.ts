/**
 * Search embedding models: their build progress, adding the assigned model, switching to it and retrying its failed
 * documents.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Privacy } from "@envoyos/protocol/ai/Profiles"
import { Effect, Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

type Models = ReadonlyArray<typeof SearchModel.Type>

/**
 * The model reads and writes of the search screen.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SearchModelSource {
  readonly models: Atom.Atom<AsyncResult.AsyncResult<Models, unknown>>
  readonly add: Atom.AtomResultFn<typeof Privacy.Type, Models, unknown>
  /** Switch search to the model with this key. Each model has its own write. */
  readonly activate: (key: string) => Atom.AtomResultFn<void, Models, unknown>
  /** Queue the failed documents of the model with this key again. Each model has its own write. */
  readonly retry: (key: string) => Atom.AtomResultFn<void, Models, unknown>
}

/**
 * Poll every 2 seconds while a model has queued documents, so the screen follows a build until every document has
 * a vector or has failed.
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
 * Read the models, start building the model assigned to "Search embeddings", switch search to a built model and
 * embed a model's failed documents again. Adding needs a fresh sign-in and fails `Conflict` while another model
 * builds. Activating fails `Conflict` while documents remain queued. Only search reads refresh.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const searchModels: SearchModelSource = {
  models,
  add: EnvoyosApiClient.runtime.fn<typeof Privacy.Type>()(
    Effect.fnUntraced(function*(privacy) {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.addModel({ payload: { privacy } }).pipe(
        endpointWrite(queryKeys.search.invalidate)
      )
    })
  ).pipe(Atom.setIdleTTL(0)),
  activate: Atom.family((key: string) =>
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.workspaceMaintenance.activateModel({ payload: { key } }).pipe(
          endpointWrite(queryKeys.search.invalidate)
        )
      })
    ).pipe(Atom.setIdleTTL(0))
  ),
  retry: Atom.family((key: string) =>
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.workspaceMaintenance.retryModel({ payload: { key } }).pipe(
          endpointWrite(queryKeys.search.invalidate)
        )
      })
    ).pipe(Atom.setIdleTTL(0))
  )
}
