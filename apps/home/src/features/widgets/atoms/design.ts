/**
 * Each builder session owns its generation result.
 * @stability unstable
 * @since 0.0.1
 */
import { intelligence } from "@envoyos/api/Intelligence"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Atom } from "effect/reactivity"

// The typed operator client would add every API group to the chunks the desktop shares with the builder.
const designWidget = Endpoint.make(intelligence.endpoints.designWidget, { baseUrl: "" })

/** @internal */
export const design = Connection.runtime.fn((input: Endpoint.Input<typeof intelligence.endpoints.designWidget>) =>
  Endpoint.declared(designWidget(input))
).pipe(Atom.setIdleTTL(0))
