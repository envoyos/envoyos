/**
 * Keep credential operations scoped to the mounted owner screen.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { Atom } from "effect/reactivity"

/** @internal */
export const review = EnvoyosApiClient.mutation("installations", "planConfiguration").pipe(Atom.setIdleTTL(0))

/** @internal */
export const apply = EnvoyosApiClient.mutation("installations", "submit").pipe(Atom.setIdleTTL(0))

/** @internal */
export const domainLink = EnvoyosApiClient.mutation("installations", "domainLink").pipe(Atom.setIdleTTL(0))

/** @internal */
export const move = EnvoyosApiClient.mutation("installations", "submit").pipe(Atom.setIdleTTL(0))
