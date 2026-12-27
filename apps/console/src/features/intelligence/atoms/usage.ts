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
import { monthStart } from "../model/usage.ts"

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
 * The first millisecond of today in UTC. It changes at UTC midnight, so a range read from it moves with the day in a
 * Console left open overnight.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const utcDayAtom = Atom.readable((get) => {
  const now = Date.now()
  const handle = setTimeout(() => get.refreshSelf(), day - now % day)
  get.addFinalizer(() => clearTimeout(handle))

  return rangeStart(1, now)
})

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
 * Where the usage page starts reading: the first day of the range, or of the month when that is earlier, so the
 * month's spend is always whole.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function usageFrom(days: UsageRange, now = Date.now()) {
  return Math.min(rangeStart(days, now), monthStart(now))
}

/**
 * The most requests the server lists, newest first.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requestLimit = 500

/**
 * Daily totals per app, role, provider, model and agent from `from`, the `rangeStart` of a range read with
 * `utcDayAtom`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const costsAtom = Atom.family((from: number) =>
  EnvoyosApiClient.query("intelligence", "costs", {
    query: { from },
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
 * Request count, failure rate, P95 latency and unresolved charges from `from`, computed by the server over every
 * request in the range. Read `from` as for `costsAtom`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const usageSummaryAtom = Atom.family((from: number) =>
  EnvoyosApiClient.query("intelligence", "usageSummary", {
    query: { from },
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
