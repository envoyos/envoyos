/**
 * Automation rules, their recent runs and the one write that changes them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type Change, Inventory } from "@envoyos/protocol/Automation"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

const decodeInventory = Schema.decodeUnknownEffect(Inventory)

/**
 * The apps a rule may use, every rule and the recent rule runs.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const automationsAtom = previewQuery(
  EnvoyosApiClient.query("events", "rules", { reactivityKeys: queryKeys.automations.list, timeToLive: "1 minute" }),
  (preview, get) =>
    preview.list(previewView("automations"), get).pipe(Effect.flatMap((rows) => decodeInventory(rows[0])))
)

/**
 * Save, dry-run, pause, decide or replay a rule. A dry run changes nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeRule = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof Change.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient
      const keys = payload._tag === "preview" ? [] : queryKeys.automations.invalidate

      yield* client.events.changeRule({ payload }).pipe(endpointWrite(keys))
    })
  ),
  (payload, preview, get) =>
    preview.write("changeRule")({ row: payload, params: { id: "" }, key: crypto.randomUUID(), value: "" }, get).pipe(
      Effect.andThen(Effect.sync(() => get.refresh(automationsAtom)))
    )
).pipe(Atom.setIdleTTL(0))
