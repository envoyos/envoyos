import { Change, Invite, Simulation } from "@envoyos/api/Installations"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"
import type { Operation } from "../../../atoms/operation.ts"

const change = EnvoyosApiClient.mutation("installations", "change")
const simulate = EnvoyosApiClient.mutation("installations", "simulate")

/** @internal */
export const installationHistory = Atom.family((id: string) =>
  EnvoyosApiClient.query("installations", "audit", { params: { id }, reactivityKeys: queryKeys.platform.list })
)

/** @internal */
export const changeInstallation: Operation = ({ row, params }, get) =>
  Schema.decodeUnknownEffect(Change)(row).pipe(
    Effect.flatMap((payload) =>
      get.setResult(change, { params, payload, reactivityKeys: queryKeys.platform.invalidate })
    )
  )

/** @internal */
export const simulateAccess: Operation = ({ row, params }, get) =>
  Schema.decodeUnknownEffect(Simulation)(row).pipe(
    Effect.flatMap((payload) => get.setResult(simulate, { params, payload }))
  )

const invite = EnvoyosApiClient.mutation("installations", "invite")

/** @internal */
export const inviteReader: Operation = ({ row, params }, get) =>
  Schema.decodeUnknownEffect(Invite)(row).pipe(
    Effect.flatMap((payload) =>
      get.setResult(invite, { params, payload, reactivityKeys: queryKeys.inventory.invalidate })
    )
  )
