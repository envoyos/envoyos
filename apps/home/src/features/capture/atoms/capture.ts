/**
 * Sending captured text to a capture handler.
 * @stability unstable
 * @since 0.0.1
 */
import { intents } from "@envoyos/api/Intents"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Atom } from "effect/reactivity"

const capture = Endpoint.make(intents.endpoints.capture, { baseUrl: "" })

/**
 * Send one capture. A retry with the same key answers with the run the first one started.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const captureAtom = Connection.runtime.fn((input: Endpoint.Input<typeof intents.endpoints.capture>) =>
  Endpoint.declared(capture(input))
).pipe(Atom.setIdleTTL(0))
