/**
 * File location and transfer control for the owner.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

/**
 * Where app files live. It polls every 3 seconds while files move, only while the page is visible.
 * @internal
 */
export const placement = EnvoyosApiClient.query("dashboard", "storagePlacement", {
  reactivityKeys: queryKeys.inventory.list
}).pipe(
  refreshWhileVisible((result) =>
    Option.getOrUndefined(AsyncResult.value(result))?.state === "moving" ? "3 seconds" : undefined
  )
)

/** @internal */
export const moveFiles = EnvoyosApiClient.mutation("dashboard", "moveStorage").pipe(Atom.setIdleTTL(0))
