/**
 * Notification delivery rules: the saved preferences and the writes that change them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"

const keys = queryKeys.settings.changed("delivery")

/**
 * The saved delivery rules, one per routing scope. `*` stands for every app or category.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const preferencesAtom = EnvoyosApiClient.query("notifications", "preferences", {
  reactivityKeys: queryKeys.settings.detail("delivery"),
  timeToLive: "1 minute"
})

/**
 * The family key of one routing scope, for `saveRule` and `clearRule`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function scopeKey({ app, category }: Pick<Preference, "app" | "category">) {
  return app + "/" + category
}

const save = Effect.fnUntraced(function*(payload: Preference) {
  const client = yield* EnvoyosApiClient

  return yield* client.notifications.save({ payload }).pipe(endpointWrite(keys))
})

/**
 * Save the rule of one routing scope, keyed by `scopeKey`. Quiet hours are the rule of the `*` scope. Only that scope's
 * dialog shows pending.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveRule = Atom.family((_scope: string) =>
  EnvoyosApiClient.runtime.fn<Preference>()(save).pipe(Atom.setIdleTTL(0))
)

/**
 * Remove the rule of one routing scope, so its alerts follow the next matching rule.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const clearRule = Atom.family((_scope: string) =>
  EnvoyosApiClient.runtime.fn<Pick<Preference, "app" | "category">>()((scope) => save({ ...scope, rule: null })).pipe(
    Atom.setIdleTTL(0)
  )
)
