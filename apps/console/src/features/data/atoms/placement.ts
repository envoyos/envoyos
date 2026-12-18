/**
 * File location and transfer control for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

/** @internal */
export const placement = EnvoyosApiClient.query("dashboard", "storagePlacement", {
  reactivityKeys: queryKeys.inventory.list
})

/** @internal */
export const moveFiles = EnvoyosApiClient.mutation("dashboard", "moveStorage").pipe(Atom.setIdleTTL(0))
