/**
 * Automation rules, their recent runs and the one write that changes them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Change } from "@envoyos/protocol/Automation"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The apps a rule may use, every rule and the recent rule runs.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const automationsAtom = EnvoyosApiClient.query("events", "rules", {
  reactivityKeys: queryKeys.automations.list,
  timeToLive: "1 minute"
})

/**
 * Save, dry-run, pause, decide or replay a rule. A dry run changes nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeRule = EnvoyosApiClient.runtime.fn<typeof Change.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient
    const keys = payload._tag === "preview" ? [] : queryKeys.automations.invalidate

    yield* client.events.changeRule({ payload }).pipe(endpointWrite(keys))
  })
).pipe(Atom.setIdleTTL(0))
