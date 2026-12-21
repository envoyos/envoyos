/**
 * Search embedding models: their build progress, adding the assigned model and switching to it.
 * @stability unstable
 * @since 0.0.1
 */
import type { SearchModel } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { privacy } from "@envoyos/protocol/ai/Profiles"
import type { AsyncResult } from "effect/reactivity"
import { Atom } from "effect/reactivity"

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

const models = EnvoyosApiClient.query("workspaceMaintenance", "models", { reactivityKeys: queryKeys.inventory.list })
const addModel = EnvoyosApiClient.mutation("workspaceMaintenance", "addModel")
const activateModel = EnvoyosApiClient.mutation("workspaceMaintenance", "activateModel")

/**
 * Read the models, start building the model assigned to "Search embeddings", and switch search to a built model.
 * Adding needs a fresh sign-in and fails `Conflict` while another model builds. Activating fails `Conflict` while
 * documents remain queued.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const searchModels: SearchModelSource = {
  models,
  add: Atom.fn<typeof privacy.Type>()((privacy, get) =>
    get.setResult(addModel, { payload: { privacy }, reactivityKeys: queryKeys.inventory.invalidate })
  ).pipe(Atom.setIdleTTL(0)),
  activate: Atom.fn<string>()((key, get) =>
    get.setResult(activateModel, { payload: { key }, reactivityKeys: queryKeys.inventory.invalidate })
  ).pipe(Atom.setIdleTTL(0))
}
