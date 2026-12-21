/**
 * Owner changes to one installed app: its name, status and grants, access checks, guest invitations and audit
 * history.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type Change,
  Decision,
  History,
  Installed,
  Invitation,
  type Invite,
  type Simulation
} from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect, Predicate, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, type PreviewSource, previewView, previewWrite } from "../../../atoms/preview.ts"
import { guestsAtom } from "../../access/atoms/access.ts"
import { applicationsAtom } from "./applications.ts"

// Preview keeps each app's audit history on its row in the applications fixture.
const previewHistory = (id: InstallationId, preview: PreviewSource, get: Atom.AtomContext) =>
  preview.list(previewView("applications"), get).pipe(
    Effect.flatMap((rows) =>
      Schema.decodeUnknownEffect(History)(
        rows.find(({ installation }) => Predicate.hasProperty(installation, "id") && installation.id === id)?.audit
      )
    )
  )

/**
 * The audit history of one installation, newest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const installationHistoryAtom = Atom.family((id: InstallationId) =>
  previewQuery(
    EnvoyosApiClient.query("installations", "audit", {
      params: { id },
      reactivityKeys: queryKeys.platform.detail(id),
      timeToLive: "1 minute"
    }),
    (preview, get) => previewHistory(id, preview, get)
  )
)

/**
 * Rename, reset the name of, enable, disable or change the grants of one installation. The payload carries the
 * revision the owner reviewed, so a concurrent change fails with `Conflict`.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeInstallation = Atom.family((id: InstallationId) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof Change.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.installations.change({ params: { id }, payload }).pipe(
          endpointWrite([...queryKeys.platform.changed(id), ...queryKeys.platform.list])
        )
      })
    ),
    (payload, preview, get) =>
      preview.write("changeInstallation")({ row: { ...payload, id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Installed)),
        Effect.tap(() =>
          Effect.sync(() => {
            get.refresh(applicationsAtom)
            get.refresh(installationHistoryAtom(id))
          })
        )
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Check whether one installation may use an operation on a resource. Nothing runs and nothing changes.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const simulateAccess = Atom.family((id: InstallationId) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof Simulation.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.installations.simulate({ params: { id }, payload }).pipe(endpointWrite([]))
      })
    ),
    (payload, preview, get) =>
      preview.write("simulateAccess")({ row: { ...payload, id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Decision))
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Create a one-time guest invitation for one installation. The new guest appears in Members.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const inviteGuest = Atom.family((id: InstallationId) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof Invite.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.installations.invite({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.access.list)
        )
      })
    ),
    (payload, preview, get) =>
      preview.write("inviteGuest")({ row: { ...payload, id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Invitation)),
        Effect.tap(() => Effect.sync(() => get.refresh(guestsAtom(""))))
      )
  ).pipe(Atom.setIdleTTL(0))
)
