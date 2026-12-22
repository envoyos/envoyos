/**
 * The model catalog with prices, and the models a local Ollama server offers.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

/**
 * The model catalog with prices.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogAtom = EnvoyosApiClient.query("intelligence", "catalog", { timeToLive: "5 minutes" })

const idle = Atom.make(Effect.succeed<ReadonlyArray<string>>([]))

/**
 * The models on the local Ollama server. The server is contacted only once `enabled` is set, when the owner selects
 * Ollama.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const localModelsAtom = Atom.family((enabled: boolean) =>
  enabled ? EnvoyosApiClient.query("intelligence", "localModels", {}) : idle
)
