/**
 * Runs integration cases against a fresh provider receiver and builds calls through a binding.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { connections, syncs } from "@envoyos/integrations/Schema"
import type { BindingId } from "@envoyos/sdk/Identifiers"
import { toolFlows } from "@envoyos/workflows/Schema"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"
import { providerReceiver } from "./IntegrationProviders.ts"

/**
 * The Google OAuth callback that the provider receiver accepts.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const callback = "https://api.os.localhost/integrations/google/callback"

/**
 * Lists calendar events.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const list = "google.calendar.events.list"

/**
 * Creates a calendar event, which waits for the owner's approval.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const create = "google.calendar.events.create"

/**
 * Reads one calendar event.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const get = "google.calendar.events.get"

/**
 * A binding and the revision a call presents.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export type Slot = { id: BindingId; revision: number }

/**
 * The provider receiver a case runs against.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export type Receiver = Effect.Success<ReturnType<typeof providerReceiver>>

/**
 * Builds a call of `operation` through `slot` with a new idempotency key and no input.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const invocation = (slot: Slot, operation = list) => ({
  binding: slot.id,
  revision: slot.revision,
  key: randomUUID(),
  operation,
  input: {}
})

/**
 * Runs `test` against a fresh provider receiver. Sync, flow and probe passes take the due work of every owner in small
 * batches, so earlier cases' syncs pause, their flows stop and their accounts count as just checked.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const withProviders = Effect.fnUntraced(
  function*<A, E, R>(test: (receiver: Receiver) => Effect.Effect<A, E, R>) {
    const { runtime } = yield* Postgres
    const receiver = yield* providerReceiver(callback)

    return yield* Effect.gen(function*() {
      const db = yield* Database

      yield* db.update(syncs).set({ state: "paused" })
      yield* db.update(toolFlows).set({ enabled: false })
      yield* db.update(connections).set({ checked: Number.MAX_SAFE_INTEGER })

      return yield* test(receiver)
    }).pipe(Effect.provide([runtime, receiver.services]))
  }
)
