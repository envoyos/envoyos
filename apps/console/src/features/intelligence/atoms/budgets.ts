/**
 * AI budgets with their live balances.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { budget } from "@envoyos/protocol/ai/Budgets"
import { BudgetStatus } from "@envoyos/protocol/AIBudgets"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { previewBalance } from "../model/spend.ts"

const decodeConfig = Schema.decodeUnknownEffect(budget)

const decodeBudget = Schema.decodeUnknownEffect(BudgetStatus)

/**
 * Every budget with its balance in the current UTC window. Preview estimates each balance from its usage fixtures.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const budgetsAtom = previewQuery(
  EnvoyosApiClient.query("intelligence", "budgets", { reactivityKeys: queryKeys.budgets.list, timeToLive: "1 minute" }),
  (preview, get) =>
    Effect.all([preview.list(previewView("budgets"), get), preview.list(previewView("usage"), get)]).pipe(
      Effect.flatMap(([policies, usage]) =>
        Effect.forEach(policies, ({ id, name: _, ...fields }) =>
          decodeConfig(fields).pipe(
            Effect.flatMap((config) =>
              decodeBudget({ id, key: String(id), config, usage: previewBalance(config, usage, Date.now()) })
            )
          ))
      )
    )
)

/**
 * Create or replace the budget for one scope and period.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveBudget = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof budget.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.budget({ payload }).pipe(endpointWrite(queryKeys.budgets.list))
    })
  ),
  (payload, preview, get) =>
    preview.write("budget")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.andThen(
        decodeBudget({
          id: crypto.randomUUID(),
          key: "preview",
          config: payload,
          usage: previewBalance(payload, [], Date.now())
        })
      ),
      Effect.tap(() => Effect.sync(() => get.refresh(budgetsAtom)))
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Remove one budget.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const removeBudget = Atom.family((id: typeof Uuid.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.intelligence.removeBudget({ params: { id } }).pipe(
          endpointWrite(queryKeys.budgets.changed(id))
        )
      })
    ),
    (_, preview, get) =>
      preview.write("removeBudget")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(budgetsAtom))),
        Effect.as({ id })
      )
  ).pipe(Atom.setIdleTTL(0))
)
