/**
 * Each builder session owns its generation result.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { Atom } from "effect/reactivity"

/** @internal */
export const design = EnvoyosApiClient.mutation("intelligence", "designWidget").pipe(Atom.setIdleTTL(0))
