/**
 * The owner's access lists, one paged query per list, and the access changes.
 * @stability unstable
 * @since 0.0.1
 */
import type { AccessChange } from "@envoyos/api/Dashboard"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

const cursor = (before: string) => before ? { before } : {}

/**
 * One page of the owner's signed-in sessions. `before` is the cursor from the previous page, or `""` for the first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sessionsAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "accessSessions", {
    query: cursor(before),
    reactivityKeys: queryKeys.access.list,
    timeToLive: "1 minute"
  })
)

/**
 * One page of paired devices.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const devicesAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "accessDevices", {
    query: cursor(before),
    reactivityKeys: queryKeys.access.list,
    timeToLive: "1 minute"
  })
)

/**
 * One page of guest invitations.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const guestsAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "accessGuests", {
    query: cursor(before),
    reactivityKeys: queryKeys.access.list,
    timeToLive: "1 minute"
  })
)

/**
 * One page of saved credentials, without their values.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const credentialsAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "accessCredentials", {
    query: cursor(before),
    reactivityKeys: queryKeys.access.list,
    timeToLive: "1 minute"
  })
)

/**
 * One page of share grants.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sharesAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "accessShares", {
    query: cursor(before),
    reactivityKeys: queryKeys.access.list,
    timeToLive: "1 minute"
  })
)

/**
 * One page of identity audit records.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const auditAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("dashboard", "accessAudit", {
    query: cursor(before),
    reactivityKeys: queryKeys.access.list,
    timeToLive: "1 minute"
  })
)

/**
 * Change one access record: revoke a device or share, or approve, narrow, reset, disable or revoke an invitation.
 * Each record has its own entry, so only the acted-on row shows pending. Success refreshes the access lists.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeAccess = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<typeof AccessChange.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.dashboard.changeAccess({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.access.changed(id))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
