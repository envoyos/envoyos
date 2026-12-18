/**
 * Keep export requests local to the mounted owner screen.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { Atom } from "effect/reactivity"

/** @internal */
export const requestKit = EnvoyosApiClient.mutation("installations", "submit").pipe(Atom.setIdleTTL(0))
