/**
 * The intent the owner is looking at, the pick that sends it, and the handlers Home offers for "Open with" and quick
 * capture.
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
const listHandlers = Endpoint.make(intents.endpoints.handlers, { baseUrl: "" })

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

/**
 * Every handler of the active web apps. The palette and the capture setting read it when they open, never the desktop.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const handlersAtom = Connection.runtime.atom(Endpoint.declared(listHandlers({}))).pipe(
  Atom.setIdleTTL("30 seconds")
)
