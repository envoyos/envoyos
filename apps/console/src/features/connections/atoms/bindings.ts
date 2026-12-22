/**
 * App access to connected accounts: the list, target discovery, grants and app setup requests.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Bind, SetupRequest, TargetPage as TargetPageRequest } from "@envoyos/protocol/Integrations"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Binding, TargetPage } from "../model/binding.ts"

/**
 * Every app binding of the owner, active or revoked.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const bindingsAtom = Atom.mapResult(
  EnvoyosApiClient.query("integrations", "bindings", {
    reactivityKeys: queryKeys.bindings.list,
    timeToLive: "1 minute"
  }),
  (bindings): ReadonlyArray<Binding> => bindings
)

/**
 * Read one page of the targets an account can reach. Keyed by account, so two open pickers never share a page.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const discoverTargets = Atom.family((account: string) =>
  EnvoyosApiClient.runtime.fn<typeof TargetPageRequest.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient
      const page: TargetPage = yield* client.integrations.targets({ params: { id: account }, payload }).pipe(
        endpointWrite([])
      )

      return page
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Grant an app slot access to an account target, or replace the grant at its last observed revision.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const assignBinding = EnvoyosApiClient.runtime.fn<typeof Bind.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.integrations.assign({ payload }).pipe(
      endpointWrite([...queryKeys.bindings.list, ...payload.setup ? queryKeys.platform.changed(payload.app) : []]),
      Effect.asVoid
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Revoke one binding at the revision the owner reviewed.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const revokeBinding = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly revision: number }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      // Bindings come from the server, so an ID that is not a binding ID is a defect.
      return yield* Schema.decodeUnknownEffect(BindingId)(id).pipe(
        Effect.flatMap((binding) => client.integrations.revoke({ params: { id: binding }, payload })),
        endpointWrite(queryKeys.bindings.changed(id)),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Start an app's account setup for one slot, or read the state of the ticket the app sent. Keyed by app.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const setupAccount = Atom.family((app: string) =>
  EnvoyosApiClient.runtime.fn<typeof SetupRequest.Type["request"]>()(
    Effect.fnUntraced(function*(request) {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.setupAccount({ payload: { app, request } }).pipe(
        endpointWrite(queryKeys.platform.changed(app))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Deny one setup ticket.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const denySetup = Atom.family((ticket: string) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.integrations.denySetup({ params: { id: ticket } }).pipe(
        endpointWrite(queryKeys.platform.list),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
