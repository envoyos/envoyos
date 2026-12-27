/**
 * App access to connected accounts: the list, target discovery, grants and app setup requests.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Bind, SetupRequest } from "@envoyos/protocol/Integrations"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Option, Schema, Stream } from "effect"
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
 * The pages of targets an account can reach for one kind, such as its repositories. Writing the atom reads the next
 * page. The server accepts a grant only for a target it listed since the account last signed in, so a picker that
 * opens again reads again.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const targetsAtom = Atom.family((account: string) =>
  Atom.family((kind: string) =>
    EnvoyosApiClient.runtime.pull(
      Stream.paginate(undefined as string | undefined, (cursor) =>
        Effect.gen(function*() {
          const client = yield* EnvoyosApiClient
          const page: TargetPage = yield* client.integrations.targets({
            params: { id: account },
            payload: { kind, ...cursor !== undefined && { cursor } }
          })

          return [[page], Option.fromNullOr(page.next)] as const
        }))
    ).pipe(Atom.setIdleTTL(0))
  )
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
 * What {@link switchOn} grants. `prefer` is the target to use when the account still reaches it. `operations` picks
 * from what a target allows.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SwitchOn {
  readonly grant: Omit<typeof Bind.Type, "target" | "operations">
  readonly prefer?: string | undefined
  readonly operations: (allowed: ReadonlyArray<string> | undefined) => ReadonlyArray<string>
}

/**
 * Grant access without asking which target, when only one fits. Succeeds with `false` when the owner must choose.
 * Keyed by account and slot, so each switch has its own state.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const switchOn = Atom.family((_key: string) =>
  EnvoyosApiClient.runtime.fn<SwitchOn>()(
    Effect.fnUntraced(function*({ grant, prefer, operations }) {
      const client = yield* EnvoyosApiClient
      const page: TargetPage = yield* client.integrations.targets({
        params: { id: grant.connection },
        payload: { kind: grant.kind }
      }).pipe(endpointWrite([]))
      const target = page.targets.find((item) => item.id === prefer) ??
        (page.targets.length === 1 && page.next === null ? page.targets[0] : undefined)
      if (!target) return false

      yield* client.integrations.assign({
        payload: { ...grant, target: target.id, operations: operations(target.allowedOperations) }
      }).pipe(endpointWrite(queryKeys.bindings.list))

      return true
    })
  ).pipe(Atom.setIdleTTL(0))
)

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
