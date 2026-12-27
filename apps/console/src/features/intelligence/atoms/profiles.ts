/**
 * Model profiles and the roles assigned to them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Assignment, Profile } from "@envoyos/protocol/ai/Profiles"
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

// The server refuses to move a profile the owner gave roles to another provider, because that sends their prompts to a
// new place. The owner has just chosen that place, so release those roles, move the profile and give them back. Roles a
// default model derives stay in every save, because leaving one out turns it off.
const configure = Effect.fnUntraced(function*({ profile, previous }: ProfileChange) {
  const client = yield* EnvoyosApiClient
  const roles = previous?.roles ?? []
  const derived = roles.filter((grant) => grant.derived)
  if (!previous || derived.length === roles.length || previous.provider === profile.provider) {
    return yield* client.intelligence.configure({ payload: profile })
  }

  const { revision } = yield* client.intelligence.configure({ payload: { ...previous, roles: derived } })
  const moved = {
    ...profile,
    roles: roles.map((grant) => ({ ...grant, allowExternal: profile.provider !== "ollama" })),
    ...revision !== undefined && { revision }
  }

  return yield* client.intelligence.configure({ payload: moved }).pipe(
    Effect.tapError(() =>
      client.intelligence.configure({ payload: { ...previous, ...revision !== undefined && { revision } } })
    )
  )
})

/**
 * A profile to save. `previous` is the saved one it replaces.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ProfileChange {
  readonly profile: typeof Profile.Type
  readonly previous: typeof Profile.Type | undefined
}

/**
 * Save one model profile, keyed by its name. A new profile uses the name it is created with. A profile that moves to
 * another provider keeps its roles, and they send their prompts to the new provider.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveProfile = Atom.family((name: string) =>
  EnvoyosApiClient.runtime.fn<ProfileChange>()((change) =>
    configure(change).pipe(endpointWrite(queryKeys.profiles.changed(name)))
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Give one app task a model, or take its model away. Keyed by app and task, so one row's save never shows on another.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const assignRole = Atom.family((_task: string) =>
  EnvoyosApiClient.runtime.fn<typeof Assignment.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.assignRole({ payload }).pipe(endpointWrite(queryKeys.profiles.invalidate))
    })
  ).pipe(Atom.setIdleTTL(0))
)
