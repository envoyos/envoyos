import { Change, Invite, Simulation } from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Request } from "@envoyos/protocol/Agent"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"
import type { Operation } from "../../../atoms/operation.ts"

const change = EnvoyosApiClient.mutation("installations", "change")
const simulate = EnvoyosApiClient.mutation("installations", "simulate")
const installation = Schema.decodeUnknownEffect(Schema.Struct({ id: InstallationId }))

/** @internal */
export const installationHistory = Atom.family((id: InstallationId) =>
  EnvoyosApiClient.query("installations", "audit", { params: { id }, reactivityKeys: queryKeys.platform.list })
)

/** @internal */
export const changeInstallation: Operation = ({ row, params }, get) =>
  Effect.all([Schema.decodeUnknownEffect(Change)(row), installation(params)]).pipe(
    Effect.flatMap(([payload, params]) =>
      get.setResult(change, { params, payload, reactivityKeys: queryKeys.platform.invalidate })
    )
  )

/** @internal */
export const simulateAccess: Operation = ({ row, params }, get) =>
  Effect.all([Schema.decodeUnknownEffect(Simulation)(row), installation(params)]).pipe(
    Effect.flatMap(([payload, params]) => get.setResult(simulate, { params, payload }))
  )

const invite = EnvoyosApiClient.mutation("installations", "invite")

/** @internal */
export const inviteGuest: Operation = ({ row, params }, get) =>
  Effect.all([Schema.decodeUnknownEffect(Invite)(row), installation(params)]).pipe(
    Effect.flatMap(([payload, params]) =>
      get.setResult(invite, { params, payload, reactivityKeys: queryKeys.inventory.invalidate })
    )
  )

/** @internal */
export const hostQuery = EnvoyosApiClient.query("installations", "agent", { reactivityKeys: queryKeys.platform.list })
const submit = EnvoyosApiClient.mutation("installations", "submit")

/** @internal */
export const manageHost: Operation = ({ row }, get) =>
  Schema.decodeUnknownEffect(Request)(row).pipe(Effect.flatMap((payload) => get.setResult(submit, { payload })))
