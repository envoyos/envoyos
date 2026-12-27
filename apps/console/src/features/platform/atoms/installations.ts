/**
 * Owner changes to one installed app: its name, status and grants, access checks, guest invitations and audit
 * history.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change, Invite, Simulation } from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The audit history of one installation, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const installationHistoryAtom = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.query("installations", "audit", {
    params: { id },
    reactivityKeys: queryKeys.platform.detail(id),
    timeToLive: "1 minute"
  })
)

/**
 * Rename, reset the name of, enable, disable or change the grants of one installation. The payload carries the
 * revision the owner reviewed, so a concurrent change fails with `Conflict`.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeInstallation = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.runtime.fn<typeof Change.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      // The host report repeats each app's status and revision, so it refetches with the app.
      return yield* client.installations.change({ params: { id }, payload }).pipe(
        endpointWrite([
          ...queryKeys.platform.changed(id),
          ...queryKeys.platform.list,
          ...queryKeys.host.invalidate
        ])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Check whether one installation may use an operation on a resource. Nothing runs and nothing changes.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const simulateAccess = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.runtime.fn<typeof Simulation.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.installations.simulate({ params: { id }, payload }).pipe(endpointWrite([]))
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Create a one-time guest invitation for one installation. The new guest appears in Members.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const inviteGuest = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.runtime.fn<typeof Invite.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.installations.invite({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.access.list)
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
