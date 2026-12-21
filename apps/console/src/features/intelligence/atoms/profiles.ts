/**
 * Model profiles and the roles assigned to them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type assignment, profile } from "@envoyos/protocol/ai/Profiles"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

const decodeProfiles = Schema.decodeUnknownEffect(Schema.Array(profile))

/**
 * Every model profile, with its assigned roles.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const profilesAtom = previewQuery(
  EnvoyosApiClient.query("intelligence", "profiles", {
    reactivityKeys: queryKeys.profiles.list,
    timeToLive: "1 minute"
  }),
  (preview, get) => preview.list(previewView("models"), get).pipe(Effect.flatMap(decodeProfiles))
)

/**
 * Save one model profile, keyed by its name. A new profile uses the name it is created with.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveProfile = Atom.family((name: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof profile.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.intelligence.configure({ payload }).pipe(endpointWrite(queryKeys.profiles.changed(name)))
      })
    ),
    (payload, preview, get) =>
      preview.write("saveProfile")({ row: payload, params: { id: name }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(profilesAtom))),
        Effect.as(payload)
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Assign a model profile to one application role, or clear the assignment.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const assignRole = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof assignment.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.assignRole({ payload }).pipe(endpointWrite(queryKeys.profiles.invalidate))
    })
  ),
  (payload, preview, get) =>
    preview.write("assignRole")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.tap(() => Effect.sync(() => get.refresh(profilesAtom))),
      Effect.as(payload)
    )
)
