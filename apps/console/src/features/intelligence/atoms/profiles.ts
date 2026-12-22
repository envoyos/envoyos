/**
 * Model profiles and the roles assigned to them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { assignment, profile } from "@envoyos/protocol/ai/Profiles"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * Every model profile, with its assigned roles.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const profilesAtom = EnvoyosApiClient.query("intelligence", "profiles", {
  reactivityKeys: queryKeys.profiles.list,
  timeToLive: "1 minute"
})

/**
 * Save one model profile, keyed by its name. A new profile uses the name it is created with.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveProfile = Atom.family((name: string) =>
  EnvoyosApiClient.runtime.fn<typeof profile.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.configure({ payload }).pipe(endpointWrite(queryKeys.profiles.changed(name)))
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Assign a model profile to one application role, or clear the assignment.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const assignRole = EnvoyosApiClient.runtime.fn<typeof assignment.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.intelligence.assignRole({ payload }).pipe(endpointWrite(queryKeys.profiles.invalidate))
  })
)
