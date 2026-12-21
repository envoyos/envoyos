/**
 * AI roles apps declare, and model tests against them.
 * @stability unstable
 * @since 0.0.1
 */
import { DeclaredRole } from "@envoyos/api/Intelligence"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Evaluation, type evaluation } from "@envoyos/protocol/Knowledge"
import { Effect, Schema } from "effect"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

/**
 * The roles active apps with Intelligence access declare. Installing or changing an app changes this list.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const rolesAtom = previewQuery(
  EnvoyosApiClient.query("intelligence", "roles", { reactivityKeys: queryKeys.platform.list, timeToLive: "1 minute" }),
  (preview, get) =>
    preview.detail(previewView("ai-access"), get).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(DeclaredRole)))
    )
)

/**
 * Run a model test. A paid test records a request and a charge, so usage and budgets change.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testModel = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof evaluation.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.evaluate({ payload }).pipe(
        endpointWrite([...queryKeys.usage.invalidate, ...queryKeys.budgets.invalidate])
      )
    })
  ),
  (payload, preview, get) =>
    preview.write("testModel")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Evaluation))
    )
)
