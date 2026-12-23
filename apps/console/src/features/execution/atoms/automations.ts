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
 * Save, dry-run, pause, decide or replay a rule, keyed by what the owner acted on: `editor` for the rule editor, a rule
 * id for its row, or a run id for that run's decisions. A dry run changes nothing and answers the preview.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const changeRule = Atom.family((_key: string) =>
  EnvoyosApiClient.runtime.fn<typeof Change.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient
      const keys = payload._tag === "preview" ? [] : queryKeys.automations.invalidate

      return yield* client.events.changeRule({ payload }).pipe(endpointWrite(keys))
    })
  ).pipe(Atom.setIdleTTL(0))
)
