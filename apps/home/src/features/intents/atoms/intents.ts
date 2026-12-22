/**
 * The intent the owner is looking at, and the pick that sends it.
 * @stability unstable
 * @since 0.0.1
 */
import { intents } from "@envoyos/api/Intents"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Atom } from "effect/reactivity"

const readIntent = Endpoint.make(intents.endpoints.read, { baseUrl: "" })
const dispatchIntent = Endpoint.make(intents.endpoints.dispatch, { baseUrl: "" })

/**
 * Intent `id` as Core shows it to the owner.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const intentAtom = Atom.family((id: string) =>
  Connection.runtime.atom(Endpoint.declared(readIntent({ params: { id } }))).pipe(Atom.setIdleTTL(0))
)

/**
 * Sends intent `id` to the handler the owner picked.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const dispatchAtom = Atom.family((id: string) =>
  Connection.runtime.fn<{ readonly installation: InstallationId; readonly handler: string }>()((pick) =>
    Endpoint.declared(dispatchIntent({ params: { id }, payload: pick }))
  )
)
