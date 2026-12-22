/**
 * AI usage: daily totals, recent requests and their summary for a date range.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

const day = 86_400_000

/**
 * The first millisecond of a range of whole UTC days that ends today.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function rangeStart(days: number, now = Date.now()) {
  return (Math.floor(now / day) - days + 1) * day
}

/**
 * The date ranges the usage screen offers, in UTC days.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const usageRanges = [7, 30, 90] as const

/**
 * One of the usage screen's date ranges.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UsageRange = typeof usageRanges[number]

/**
 * The most requests the server lists, newest first.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requestLimit = 500

/**
 * Daily totals per app, role, provider, model and agent for the last `days` UTC days.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const costsAtom = Atom.family((days: number) =>
  EnvoyosApiClient.query("intelligence", "costs", {
    query: { from: rangeStart(days) },
    reactivityKeys: queryKeys.usage.list,
    timeToLive: "1 minute"
  })
)

/**
 * The newest requests, capped by the server. Use `usageSummaryAtom` for counts over a range.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const requestsAtom = EnvoyosApiClient.query("intelligence", "requests", {
  reactivityKeys: queryKeys.usage.list,
  timeToLive: "1 minute"
})

/**
 * Request count, failure rate, P95 latency and unresolved charges over the last `days` UTC days, computed by the
 * server over every request in the range.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const usageSummaryAtom = Atom.family((days: number) =>
  EnvoyosApiClient.query("intelligence", "usageSummary", {
    query: { from: rangeStart(days) },
    reactivityKeys: queryKeys.usage.list,
    timeToLive: "1 minute"
  })
)

/**
 * Record the verified cost of one unresolved request. Its budgets change with it.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const settleCharge = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<{ readonly cost: number }>()(
    Effect.fnUntraced(function*({ cost }) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.settle({ payload: { id, cost } }).pipe(
        endpointWrite([...queryKeys.usage.changed(id), ...queryKeys.budgets.invalidate])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
