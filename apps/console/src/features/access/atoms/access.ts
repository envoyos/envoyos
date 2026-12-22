/**
 * The owner's access lists, one paged query per list, and the access changes.
 * @stability unstable
 * @since 0.0.1
 */
import {
  AccessAudit,
  AccessCredential,
  AccessDevice,
  AccessGuest,
  AccessPage,
  AccessSession,
  AccessShare
} from "@envoyos/api/Access"
import type { AccessChange } from "@envoyos/api/Dashboard"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import {
  previewPageSizes,
  previewQuery,
  type PreviewSource,
  previewView,
  previewWrite
} from "../../../atoms/preview.ts"
import type { View } from "../../../lib/routeView.ts"

// Preview writes change the fixtures in place, so each list reads this revision and rebuilds after a write.
const previewRevision = Atom.make(0)

function previewPage<Row extends Schema.Top & Schema.Decoder<unknown>>(
  page: View["page"],
  row: Row,
  before: string
) {
  const decode = Schema.decodeUnknownEffect(AccessPage(row))

  return (preview: PreviewSource, get: Atom.AtomContext) => {
    get(previewRevision)

    return preview.list({ ...previewView(page), before }, get).pipe(
      Effect.flatMap((items) =>
        decode({ items, next: items.length === previewPageSizes[page] ? items.at(-1)?.id ?? null : null })
      )
    )
  }
}

const cursor = (before: string) => before ? { before } : {}

/**
 * One page of the owner's signed-in sessions. `before` is the cursor from the previous page, or `""` for the first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sessionsAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "accessSessions", {
      query: cursor(before),
      reactivityKeys: queryKeys.access.list,
      timeToLive: "1 minute"
    }),
    previewPage("sessions", AccessSession, before)
  )
)

/**
 * One page of paired devices.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const devicesAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "accessDevices", {
      query: cursor(before),
      reactivityKeys: queryKeys.access.list,
      timeToLive: "1 minute"
    }),
    previewPage("devices", AccessDevice, before)
  )
)

/**
 * One page of guest invitations.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const guestsAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "accessGuests", {
      query: cursor(before),
      reactivityKeys: queryKeys.access.list,
      timeToLive: "1 minute"
    }),
    previewPage("guests", AccessGuest, before)
  )
)

/**
 * One page of saved credentials, without their values.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const credentialsAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "accessCredentials", {
      query: cursor(before),
      reactivityKeys: queryKeys.access.list,
      timeToLive: "1 minute"
    }),
    previewPage("credentials", AccessCredential, before)
  )
)

/**
 * One page of share grants.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sharesAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "accessShares", {
      query: cursor(before),
      reactivityKeys: queryKeys.access.list,
      timeToLive: "1 minute"
    }),
    previewPage("shares", AccessShare, before)
  )
)

/**
 * One page of identity audit records.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const auditAtom = Atom.family((before: string) =>
  previewQuery(
    EnvoyosApiClient.query("dashboard", "accessAudit", {
      query: cursor(before),
      reactivityKeys: queryKeys.access.list,
      timeToLive: "1 minute"
    }),
    previewPage("audit", AccessAudit, before)
  )
)

// The preview world still names access changes after the old page actions.
const previewActions = {
  cancel: "remove",
  confirm: "confirm",
  disable: "disableGuest",
  narrow: "narrow",
  reset: "reset",
  revoke: "revoke",
  unpublish: "unpublish"
} as const satisfies Record<typeof AccessChange.Type["action"], string>

/**
 * Change one access record: revoke a device or share, or approve, narrow, reset, disable or revoke an invitation.
 * Each record has its own entry, so only the acted-on row shows pending. Success refreshes the access lists.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeAccess = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof AccessChange.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.dashboard.changeAccess({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.access.changed(id))
        )
      })
    ),
    (payload, preview, get) => {
      const row = payload.action === "confirm" || payload.action === "disable"
        ? { id, guest: payload.guestId }
        : payload.action === "narrow"
        ? { id, actions: payload.actions, revision: payload.revision }
        : { id }

      return preview.write(previewActions[payload.action])({ row, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.set(previewRevision, get(previewRevision) + 1))),
        Effect.as({ id })
      )
    }
  ).pipe(Atom.setIdleTTL(0))
)
