/**
 * Notification delivery rules: the saved preferences and the writes that change them.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { preference } from "@envoyos/protocol/Notifications"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, type PreviewSource, previewView, previewWrite } from "../../../atoms/preview.ts"
import type { Preference } from "../model/deliveryRuleForm.ts"

const keys = queryKeys.settings.changed("delivery")

const decodePreferences = Schema.decodeUnknownEffect(Schema.Array(preference))

/**
 * The saved delivery rules, one per routing scope. `*` stands for every app or category.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const preferencesAtom = previewQuery(
  EnvoyosApiClient.query("notifications", "preferences", {
    reactivityKeys: queryKeys.settings.detail("delivery"),
    timeToLive: "1 minute"
  }),
  (preview, get) =>
    preview.list({ ...previewView("settings"), area: "delivery" }, get).pipe(
      Effect.flatMap((rows) =>
        decodePreferences(rows.map((row) => ({ app: row.app, category: row.category, rule: row.preference })))
      )
    )
)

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

// Preview writes change the tab's fixtures, which the preview query then reads again.
const previewSave = (
  action: "quiet" | "clear",
  payload: Preference,
  preview: PreviewSource,
  get: Atom.FnContext
) =>
  preview.write(action)({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
    Effect.tap(() => Effect.sync(() => get.refresh(preferencesAtom))),
    Effect.as(payload)
  )

/**
 * Save the rule of one routing scope, keyed by `scopeKey`. Quiet hours are the rule of the `*` scope. Only that scope's
 * dialog shows pending.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const saveRule = Atom.family((_scope: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<Preference>()(save),
    (payload, preview, get) => previewSave("quiet", payload, preview, get)
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Remove the rule of one routing scope, so its alerts follow the next matching rule.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const clearRule = Atom.family((_scope: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<Pick<Preference, "app" | "category">>()((scope) => save({ ...scope, rule: null })),
    (scope, preview, get) => previewSave("clear", { ...scope, rule: null }, preview, get)
  ).pipe(Atom.setIdleTTL(0))
)
