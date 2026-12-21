/**
 * AI usage: daily totals, recent requests and their summary for a date range.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { CostRow, RequestRecord, UsageSummary } from "@envoyos/protocol/AIBudgets"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, type PreviewSource, previewView, previewWrite } from "../../../atoms/preview.ts"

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

const decodeCosts = Schema.decodeUnknownEffect(Schema.Array(CostRow))

const decodeRequests = Schema.decodeUnknownEffect(Schema.Array(RequestRecord))

const decodeSummary = Schema.decodeUnknownEffect(UsageSummary)

// Preview request fixtures carry only the fields the screens show.
const previewRequest = (row: Readonly<Record<string, unknown>>) => ({
  key: row.id,
  attempt: 1,
  trace: "",
  agent: null,
  run: null,
  workflow: null,
  profile: row.model,
  role: null,
  revision: 1,
  mode: "text",
  reason: null,
  pricing: null,
  reserved: 0,
  cost: null,
  estimated: 0,
  input: null,
  cached: null,
  output: null,
  reasoning: null,
  tools: null,
  first: null,
  finished: null,
  ...row
})

const previewUsage = (preview: PreviewSource, get: Atom.AtomContext) => preview.list(previewView("usage"), get)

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
  previewQuery(
    EnvoyosApiClient.query("intelligence", "costs", {
      query: { from: rangeStart(days) },
      reactivityKeys: queryKeys.usage.list,
      timeToLive: "1 minute"
    }),
    (preview, get) =>
      previewUsage(preview, get).pipe(
        Effect.map((rows) => rows.filter((row) => typeof row.day === "number" && row.day >= rangeStart(days))),
        Effect.flatMap(decodeCosts)
      )
  )
)

/**
 * The newest requests, capped by the server. Use `usageSummaryAtom` for counts over a range.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const requestsAtom = previewQuery(
  EnvoyosApiClient.query("intelligence", "requests", { reactivityKeys: queryKeys.usage.list, timeToLive: "1 minute" }),
  (preview, get) =>
    previewUsage(preview, get).pipe(
      Effect.map((rows) => rows.filter((row) => typeof row.started === "number").map(previewRequest)),
      Effect.flatMap(decodeRequests)
    )
)

/**
 * Request count, failure rate, P95 latency and unresolved charges over the last `days` UTC days, computed by the
 * server over every request in the range.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const usageSummaryAtom = Atom.family((days: number) =>
  previewQuery(
    EnvoyosApiClient.query("intelligence", "usageSummary", {
      query: { from: rangeStart(days) },
      reactivityKeys: queryKeys.usage.list,
      timeToLive: "1 minute"
    }),
    (preview, get) =>
      previewUsage(preview, get).pipe(
        Effect.flatMap((rows) => {
          const recent = rows.filter((row) => typeof row.started === "number" && row.started >= rangeStart(days))
          const durations = recent.flatMap((row) =>
            typeof row.finished === "number" && typeof row.started === "number" ? [row.finished - row.started] : []
          ).sort((a, b) => a - b)

          return decodeSummary({
            requests: recent.length,
            failureRate: recent.length ? recent.filter((row) => row.state === "failed").length / recent.length : null,
            p95: durations.length ? durations[Math.ceil(.95 * durations.length) - 1] : null,
            unresolved: recent.filter((row) => row.state === "unresolved").length
          })
        })
      )
  )
)

/**
 * Record the verified cost of one unresolved request. Its budgets change with it.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const settleCharge = Atom.family((id: typeof Uuid.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly cost: number }>()(
      Effect.fnUntraced(function*({ cost }) {
        const client = yield* EnvoyosApiClient

        return yield* client.intelligence.settle({ payload: { id, cost } }).pipe(
          endpointWrite([...queryKeys.usage.changed(id), ...queryKeys.budgets.invalidate])
        )
      })
    ),
    ({ cost }, preview, get) =>
      preview.write("settle")({ row: { id, cost }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.andThen(() => get.result(requestsAtom)),
        Effect.flatMap((rows) => Effect.fromNullishOr(rows.find((row) => row.id === id))),
        Effect.tap(() =>
          Effect.sync(() => {
            get.refresh(requestsAtom)
            for (const days of usageRanges) get.refresh(costsAtom(days))
          })
        )
      )
  ).pipe(Atom.setIdleTTL(0))
)
