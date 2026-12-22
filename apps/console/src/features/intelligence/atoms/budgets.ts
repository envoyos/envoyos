/**
 * AI budgets with their live balances.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { budget } from "@envoyos/protocol/ai/Budgets"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * Every budget with its balance in the current UTC window.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const budgetsAtom = EnvoyosApiClient.query("intelligence", "budgets", {
  reactivityKeys: queryKeys.budgets.list,
  timeToLive: "1 minute"
})

/**
 * Create or replace the budget for one scope and period.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveBudget = EnvoyosApiClient.runtime.fn<typeof budget.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.intelligence.budget({ payload }).pipe(endpointWrite(queryKeys.budgets.list))
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Remove one budget.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const removeBudget = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.removeBudget({ params: { id } }).pipe(
        endpointWrite(queryKeys.budgets.changed(id))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
